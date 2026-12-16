//go:build js && wasm

package main

import (
	"archive/zip"
	"bytes"
	"fmt"
	pathpkg "path"
	"sort"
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

	services = append(services, service)
	mainFilepaths = append(mainFilepaths, mainFilepath)

	if err != nil {
		return errorResult(err.Error())
	}

	return len(services) - 1
}

func getService(index js.Value) (*pf.Service, error) {
	i := index.Int()

	if i < 0 || i >= len(services) {
		return nil, fmt.Errorf("invalid service index: %d", i)
	}

	return services[i], nil
}

func getErrorReport(this js.Value, args []js.Value) any {
	i := args[0].Int()

	if i < 0 || i >= len(services) {
		return fmt.Sprintf("invalid service index: %d", i)
	}

	if services[i].IsBroken() {
		report, _ := services[i].GetErrorReport()
		return report
	}

	return nil
}

func getFilepath(this js.Value, args []js.Value) any {
	if len(args) == 0 {
		return ""
	}

	index := args[0].Int()

	if index < 0 || index >= len(mainFilepaths) {
		return ""
	}

	return mainFilepaths[index]
}

func compileMain(this js.Value, args []js.Value) any {
	service, err := getService(args[0])
	if err != nil {
		return err.Error()
	}

	mainFilepath := mainFilepaths[args[0].Int()]

	main, err := fs.ReadFile(mainFilepath)
	if err != nil {
		return err.Error()
	}

	if err := service.InitializeFromCode(mainFilepath, string(main)); err != nil {
		errorReport, _ := service.GetErrorReport()
		return errorReport
	}

	service.Update(
		pf.Dependencies{
			OutHandler: service.MakeCapturingOutHandler(),
		},
	)

	return nil
}

func do(this js.Value, args []js.Value) any {
	service, e := getService(args[0])
	if e != nil {
		return e.Error()
	}

	code := args[1].String()

	if code == "" {
		compileMain(this, []js.Value{args[0]})
		return ""
	}

	result, _ := service.Do(code)

	if errorsExist, _ := service.ErrorsExist(); errorsExist {
		errors, _ := service.GetErrorReport()
		return text.GetTuiRenderer(-1)(errors)
	}

	if result.T == pf.ERROR {
		e := result.V.(*pf.Error)

		if e.Message == "" {
			e = err.CreateErr(e.ErrorId, e.Token, e.Args...)
		}

		return text.GetTuiRenderer(-1)(
			"[0] " + text.ERROR + e.Message +
				err.DescribePos(e.Token) + ".",
		)
	}

	dump, _ := service.Dump()

	if service.PostHappened() {
		return dump
	}

	return dump + service.ToString(result)
}

func zipDirectory(this js.Value, args []js.Value) any {
	if fs == nil {
		return errorResult("filesystem has not been initialized")
	}

	directory := pathpkg.Clean(strings.TrimPrefix(args[0].String(), "./"))
	if directory == "" {
		directory = "."
	}

	filenames, err := fs.GetFilenames(directory, true)
	if err != nil {
		return errorResult(err.Error())
	}

	sort.Strings(filenames)

	var buffer bytes.Buffer
	archive := zip.NewWriter(&buffer)

	for _, filename := range filenames {
		name := filename

		if directory != "." {
			name = strings.TrimPrefix(
				strings.TrimPrefix(filename, directory),
				"/",
			)
		}

		contents, err := fs.ReadFile(filename)
		if err != nil {
			archive.Close()
			return errorResult(err.Error())
		}

		writer, err := archive.Create(name)
		if err != nil {
			archive.Close()
			return errorResult(err.Error())
		}

		if _, err := writer.Write(contents); err != nil {
			archive.Close()
			return errorResult(err.Error())
		}
	}

	if err := archive.Close(); err != nil {
		return errorResult(err.Error())
	}

	result := js.Global().Get("Object").New()
	result.Set("ok", true)

	bytesJS := js.Global().Get("Uint8Array").New(buffer.Len())
	js.CopyBytesToJS(bytesJS, buffer.Bytes())
	result.Set("data", bytesJS)

	return result
}

func errorResult(message string) js.Value {
	result := js.Global().Get("Object").New()
	result.Set("ok", false)
	result.Set("error", message)
	return result
}

func main() {
	initializer.RegisterWasmGoPackages(registry.Packages)

	js.Global().Set(
		"pipefishCompile",
		js.FuncOf(compile),
	)

	js.Global().Set(
		"pipefishGetErrorReport",
		js.FuncOf(getErrorReport),
	)

	js.Global().Set(
		"pipefishCompileMain",
		js.FuncOf(compileMain),
	)

	js.Global().Set(
		"pipefishDo",
		js.FuncOf(do),
	)

	js.Global().Set(
		"pipefishGetFilepath",
		js.FuncOf(getFilepath),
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

	js.Global().Set(
		"pipefishZipDirectory",
		js.FuncOf(zipDirectory),
	)

	select {}
}