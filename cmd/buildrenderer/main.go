package main

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
)

func main() {
	if err := os.MkdirAll("web/assets", 0755); err != nil {
		panic(err)
	}

	output := filepath.Join("web", "assets", "renderer.wasm")

	cmd := exec.Command(
		"go",
		"build",
		"-o", output,
		"./cmd/renderwasm",
	)

	cmd.Env = append(os.Environ(),
		"GOOS=js",
		"GOARCH=wasm",
	)

	cmd.Stdout = os.Stdout
	cmd.Stderr = os.Stderr

	if err := cmd.Run(); err != nil {
		panic(fmt.Errorf("building renderer WASM: %w", err))
	}
}