//go:build js && wasm

package main

import (
	"fmt"
	"strings"
	"syscall/js"

	"github.com/pf-lang/pipefish/source/err"
	"github.com/pf-lang/pipefish/source/filesystem"
	"github.com/pf-lang/pipefish/source/initializer"
	"github.com/pf-lang/pipefish/source/pf"
	"github.com/pf-lang/pipefish/source/text"
	"github.com/pf-lang/pipefish/web-component/generated-go/registry"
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

	// A broken service can still have useful compiler diagnostics.
	// Other initialization failures remain ordinary errors.
	if err != nil && !service.IsBroken() {
		return errorResult(err.Error())
	}

	services = append(services, service)
	mainFilepaths = append(mainFilepaths, mainFilepath)

	returnValue := js.Global().Get("Object").New()
	returnValue.Set("serviceIndex", len(services)-1)
	returnValue.Set("errorReport", getServiceErrorReport(service))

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
		return operationResult("", getServiceErrorReport(service))
	}

	if result.T == pf.ERROR {
		e := result.V.(*pf.Error)

		if e.Message == "" {
			e = err.CreateErr(e.ErrorId, e.Token, e.Args...)
		}

		return operationResult(
			text.GetTuiRenderer(-1)(
				"[0] "+text.ERROR+e.Message+
					err.DescribePos(e.Token)+".",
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
		report = js.Global().Get("Array").New()
	}

	value.Set("errorReport", report)

	return value
}

func getServiceErrorReport(service *pf.Service) js.Value {
	result := js.Global().Get("Array").New()

	if !service.IsBroken() {
		return result
	}

	errors := service.GetErrors()

	for _, e := range errors {

		if e.Message == "" {
			e = err.CreateErr(e.ErrorId, e.Token, e.Args...)
		}

		item := js.Global().Get("Object").New()

		item.Set("errorCode", e.ErrorId)
		item.Set("message", e.Message)
		item.Set("explanation", e.Explanation)

		sourceFile := ""
		var startLine, startPosition, endLine, endPosition any

		if e.Token == nil {
			startLine = js.Null()
			startPosition = js.Null()
			endLine = js.Null()
			endPosition = js.Null()
		} else {
			sourceFile = e.Token.Source
			startLine = e.Token.Line
			startPosition = e.Token.ChStart + 1
			endLine = e.Token.Line
			endPosition = e.Token.ChEnd + 1
		}

		item.Set("sourceFile", sourceFile)
		item.Set("startLine", startLine)
		item.Set("startPosition", startPosition)
		item.Set("endLine", endLine)
		item.Set("endPosition", endPosition)

		result.Call("push", item)
	}

	return result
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
		"pipefishWasmReady",
		true,
	)

	select {}
}
