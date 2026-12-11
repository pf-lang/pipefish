//go:build js && wasm

package filesystem

import (
	"fmt"
	"math/big"
	"syscall/js"
	"time"
)

type JSFileSystem struct {
	vfs js.Value
}

var _ FileSystem = (*JSFileSystem)(nil)

func NewJSFileSystem(vfs js.Value) *JSFileSystem {
	return &JSFileSystem{vfs: vfs}
}

// call invokes a method on the JavaScript VFS and converts JavaScript
// exceptions into Go errors.
func (fs *JSFileSystem) call(method string, args ...any) (
	result js.Value,
	err error,
) {
	defer func() {
		if recovered := recover(); recovered != nil {
			err = fmt.Errorf("javascript %s: %v", method, recovered)
		}
	}()

	result = fs.vfs.Call(method, args...)
	return
}

func (fs *JSFileSystem) ReadFile(path string) ([]byte, error) {
	result, err := fs.call("readFile", path)
	if err != nil {
		return nil, err
	}

	data := make([]byte, result.Get("length").Int())
	js.CopyBytesToGo(data, result)

	return data, nil
}

func (fs *JSFileSystem) WriteFile(path string, data []byte) error {
	array := js.Global().Get("Uint8Array").New(len(data))
	js.CopyBytesToJS(array, data)

	_, err := fs.call("writeFile", path, array)
	return err
}

func (fs *JSFileSystem) DeleteFile(path string) error {
	_, err := fs.call("deleteFile", path)
	return err
}

func (fs *JSFileSystem) FileExists(path string) bool {
	result, err := fs.call("fileExists", path)
	if err != nil {
		return false
	}

	return result.Bool()
}

func (fs *JSFileSystem) Rename(oldPath, newPath string) error {
	_, err := fs.call("rename", oldPath, newPath)
	return err
}

func (fs *JSFileSystem) GetFilenames(
	directory string,
	recursive bool,
) ([]string, error) {
	return fs.getNames("getFilenames", directory, recursive)
}

func (fs *JSFileSystem) GetDirectoryNames(
	directory string,
	recursive bool,
) ([]string, error) {
	return fs.getNames("getDirectoryNames", directory, recursive)
}

func (fs *JSFileSystem) getNames(
	method string,
	directory string,
	recursive bool,
) ([]string, error) {
	result, err := fs.call(method, directory, recursive)
	if err != nil {
		return nil, err
	}

	names := make([]string, result.Length())

	for i := range names {
		names[i] = result.Index(i).String()
	}

	return names, nil
}

func (fs *JSFileSystem) CreateDirectory(path string) error {
	_, err := fs.call("createDirectory", path)
	return err
}

func (fs *JSFileSystem) DeleteDirectory(path string) error {
	_, err := fs.call("deleteDirectory", path)
	return err
}

func (fs *JSFileSystem) ModTime(path string) time.Time {
	result, err := fs.call("stat", path)
	if err != nil {
		return time.Time{}
	}

	timestamp := result.Get("mtime")
	if timestamp.Type() != js.TypeBigInt {
		return time.Time{}
	}

	nanoseconds, ok := new(big.Int).SetString(
		timestamp.Call("toString").String(),
		10,
	)
	if !ok {
		return time.Time{}
	}

	seconds, remainder := new(big.Int), new(big.Int)
	seconds.QuoRem(
		nanoseconds,
		big.NewInt(1_000_000_000),
		remainder,
	)

	return time.Unix(seconds.Int64(), remainder.Int64())
}