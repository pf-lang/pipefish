//go:build js && wasm

package main

import (
	"fmt"
	"strings"
	"syscall/js"

	"github.com/tim-hardcastle/pipefish/source/err"
	"github.com/tim-hardcastle/pipefish/source/filesystem"
	"github.com/tim-hardcastle/pipefish/source/initializer"
	"github.com/tim-hardcastle/pipefish/source/pf"
	"github.com/tim-hardcastle/pipefish/source/text"
	"github.com/tim-hardcastle/pipefish/web-component/generated-go/registry"
)

var (
	services      []*pf.Service
	mainFilepaths []string
	fs            filesystem.FileSystem
	jsFS          js.Value
)

func compile(this js.Value, args []js.Value) any {
	if len(args) < 2 || !args[0].Truthy() || !args[1].Truthy() {
		return errorResult("expected a VFS and a list of source paths")
	}

	if fs == nil {
		jsFS = args[0]
		fs = filesystem.NewJSFileSystem(jsFS)
	} else if !jsFS.Equal(args[0]) {
		return errorResult("all services must use the same VFS")
	}

	paths := args[1]
	mainFilepath := ""

	for i := 0; i < paths.Length(); i++ {
		path := paths.Index(i).String()

		if mainFilepath == "" && strings.HasSuffix(path, ".pf") {
			mainFilepath = path
		}
	}

	var main []byte
	var err error

	if mainFilepath != "" {
		main, err = fs.ReadFile(mainFilepath)
		if err != nil {
			return errorResult(err.Error())
		}
	}

	service := pf.NewService().Update(
		pf.Dependencies{FileSystem: fs},
	)

	err = service.InitializeFromCode(mainFilepath, string(main))

	service.Update(
		pf.Dependencies{
			OutHandler: service.MakeCapturingOutHandler(),
		},
	)

	if err != nil {
		return errorResult(err.Error())
	}

	services = append(services, service)
	mainFilepaths = append(mainFilepaths, mainFilepath)

	returnValue := js.Global().Get("Object").New()
	returnValue.Set("serviceIndex", len(services)-1)

	report := getServiceErrorReport(service)
	if report == nil {
		returnValue.Set("errorReport", js.Null())
	} else {
		returnValue.Set("errorReport", report)
	}

	return returnValue
}

func getService(index js.Value) (*pf.Service, error) {
	i := index.Int()

	if i < 0 || i >= len(services) {
		return nil, fmt.Errorf("invalid service index: %d", i)
	}

	return services[i], nil
}

func do(this js.Value, args []js.Value) any {
	service, e := getService(args[0])
	if e != nil {
		return errorResult(e.Error())
	}

	code := args[1].String()

	if code == "" {
		mainFilepath := mainFilepaths[args[0].Int()]

		main, err := fs.ReadFile(mainFilepath)
		if err != nil {
			return errorResult(err.Error())
		}

		if err := service.InitializeFromCode(mainFilepath, string(main)); err != nil {
			return operationResult("", getServiceErrorReport(service))
		}

		service.Update(
			pf.Dependencies{
				OutHandler: service.MakeCapturingOutHandler(),
			},
		)

		return operationResult("", getServiceErrorReport(service))
	}

	result, _ := service.Do(code)

	if errorsExist, _ := service.ErrorsExist(); errorsExist {
		errors, _ := service.GetErrorReport()
		return operationResult(
			text.GetTuiRenderer(-1)(errors),
			errors,
		)
	}

	if result.T == pf.ERROR {
		e := result.V.(*pf.Error)

		if e.Message == "" {
			e = err.CreateErr(e.ErrorId, e.Token, e.Args...)
		}

		return operationResult(
			text.GetTuiRenderer(-1)(
				"[0] " + text.ERROR + e.Message +
					err.DescribePos(e.Token) + ".",
			),
			nil,
		)
	}

	dump, _ := service.Dump()

	if service.PostHappened() {
		return operationResult(dump, nil)
	}

	return operationResult(
		dump+service.ToString(result),
		nil,
	)
}

func errorResult(message string) js.Value {
	result := js.Global().Get("Object").New()
	result.Set("ok", false)
	result.Set("error", message)
	return result
}

func operationResult(result string, report any) js.Value {
	value := js.Global().Get("Object").New()
	value.Set("result", result)

	if report == nil {
		value.Set("errorReport", js.Null())
	} else {
		value.Set("errorReport", report)
	}

	return value
}

func getServiceErrorReport(service *pf.Service) any {
	if !service.IsBroken() {
		return nil
	}

	report, _ := service.GetErrorReport()
	return report
}

func main() {
	initializer.RegisterWasmGoPackages(registry.Packages)

	js.Global().Set(
		"pipefishCompile",
		js.FuncOf(compile),
	)

	js.Global().Set(
		"pipefishDo",
		js.FuncOf(do),
	)

	js.Global().Set(
		"pipefishHighlight",
		js.FuncOf(func(
			this js.Value,
			args []js.Value,
		) interface{} {
			return text.BlockHighlighter(args[0].String())
		}),
	)

	js.Global().Set(
		"pipefishRenderMdAsHtml",
		js.FuncOf(func(
			this js.Value,
			args []js.Value,
		) interface{} {
			return text.RenderMdAsBookHtml(args[0].String())
		}),
	)

	js.Global().Set(
		"pipefishWasmReady",
		true,
	)

	select {}
}