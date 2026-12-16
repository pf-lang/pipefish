//go:build js && wasm

package renderer

import (
	"github.com/pf-lang/pipefish/source/text"
)

func Render(markdown string) string {
	return text.RenderMdAsBookHtml(markdown)
}
