package text

// This is the bit that knows how to render a page of a klee-book.

import (
	"reflect"
	"regexp"
	"strings"

	"github.com/pf-lang/pipefish/source/dtypes"
)

type Renderer struct {
	RenderAst func(mdNode) string
	Width     int
	LineBreak string
}

func NewAstRenderer() Renderer {
	return NewRenderer(PpAst, -1, "")
}

func Iota(s string) string {
	return s
}

func NewRenderer(fn func(mdNode) string, width int, lineBreak string) Renderer {
	return Renderer{fn, width, lineBreak}
}

func (rnd Renderer) Render(raw string) string {
	justified := Justify(rnd.Width, raw)
	ast := Parse(justified)
	textWithoutLineBreaks := rnd.RenderAst(ast)
	return strings.TrimRight(strings.ReplaceAll(textWithoutLineBreaks, "⏎", rnd.LineBreak), "\n")
}

type ContentsItem struct {
	Heading    string
	Subheading []string
}

func (rnd Renderer) ExtractHeadings(doc mdDocument) []ContentsItem {
	result := []ContentsItem{}
	for _, bit := range doc.nodes {
		if heading, ok := bit.(mdHeading); ok {
			if !(heading.level == 2 || heading.level == 3) {
				continue
			}
			hText := ""
			for _, hBit := range heading.nodes {
				hText = hText + rnd.RenderAst(hBit)
			}
			if heading.level == 2 {
				result = append(result, ContentsItem{hText, nil})
			} else {
				result[len(result)-1].Subheading = append(result[len(result)-1].Subheading, hText)
			}
		}
	}
	return result
}

func MakeRenderFunction(textWrapper map[mdStyle]func(s string) string, codeHighlighter func(s string) string) func(mdNode) string {

	var render func(mdNode) string

	render = func(n mdNode) string {
		var builder strings.Builder
		sb := &builder
		sep := ""
		switch n := n.(type) {
		case mdAlert:
			result := ""
			for _, text := range n.nodes {
				result = result + render(text)
			}
			sb.WriteString("<div class=\"")
			sb.WriteString(n.flavor)
			sb.WriteString("\"><p class=\"alert-title\">")
			sb.WriteString(strings.ToUpper(n.flavor[:1]))
			sb.WriteString(n.flavor[1:])
			sb.WriteString("</p><p>")
			sb.WriteString(result)
			sb.WriteString("</p></div>")
		case mdBlockQuote:
			result := ""
			for _, text := range n.nodes {
				result = result + render(text)
			}
			sb.WriteString("<blockquote>" + result + "</blockquote>")
		case mdCodeBlock:
			split := strings.Split(n.tag, "-")
			switch {
			case len(split) == 2 && dtypes.SetOf("coder", "editor", "ide", "reader", "service", "tui").Contains(split[1]):
				language := split[0]
				mode := split[1]
				println("language is", language)
				println("mode is", mode)
				result := ""
				for _, line := range n.lines {
					result = result + sep + codeHighlighter(line)
					sep = "\n"
				}
				if mode != "service" {
					sb.WriteString("<div class=\"vertical-break\"></div>")
				}
				sb.WriteString("<klee-")
				sb.WriteString(mode)
				sb.WriteString(" language=\"")
				sb.WriteString(language)
				sb.WriteString("\" data-flags='")
				sb.WriteString(n.flags)
				sb.WriteString("'>")
				sb.WriteString(result)
				sb.WriteString("</klee-")
				sb.WriteString(mode)
				sb.WriteString(">")
				if mode != "service" {
					sb.WriteString("<div class=\"vertical-break\"></div>")
				}
			case n.tag == "mermaid":
				sb.WriteString("<pre class=\"mermaid\">\n")
				sb.WriteString(strings.Join(n.lines, "\n"))
				sb.WriteString("\n</pre>")
			default:
				sb.WriteString("<pre class=\"code-block\" data-label=\"")
				sb.WriteString(n.tag)
				sb.WriteString("\"><code>")
				sb.WriteString(strings.Join(n.lines, "\n"))
				sb.WriteString("</code></pre>")
			}
		case mdDocument:
			for _, block := range n.nodes {
				sb.WriteString(sep)
				sb.WriteString(render(block))
				sep = "\n\n"
			}
		case mdFormat:
			for _, text := range n.nodes {
				if plain, ok := text.(mdText); ok {
					sb.WriteString(textWrapper[n.style](plain.text))
				} else {
					sb.WriteString(render(text))
				}
			}
		case mdHeading:
			text := ""
			for _, bit := range n.nodes {
				text = text + (render(bit))
			}
			sb.WriteString(textWrapper[mdStyle(int(stH1)+n.level-1)](text))
		case mdInlineCode:
			sb.WriteString(textWrapper[stInline](n.text))
		case mdLink:
			link := n.link
			if crosslinkRegex.MatchString(link) {
				link = slugifyCrosslinkfunc(link)
			}
			sb.WriteString("<a href=\"")
			sb.WriteString(link)
			sb.WriteString("\">")
			captionText := ""
			for _, text := range n.children() {
				captionText = captionText + render(text)
			}
			sb.WriteString(captionText)
			sb.WriteString("</a>")
		case mdList:
			list := ""
			for _, item := range n.nodes {
				list = list + sep
				itemText := ""
				for _, text := range item.children() {
					itemText = itemText + render(text)
				}
				list = list + textWrapper[stListItem](itemText)
				sep = "\n"
			}
			sb.WriteString(textWrapper[stList](list))
		case mdParagraph:
			result := ""
			for _, text := range n.nodes {
				result = result + render(text)
			}
			sb.WriteString(textWrapper[stParagraph](result))
		case mdTable:
			sb.WriteString("<table>\n")
			sb.WriteString("<thead>\n")
			sb.WriteString("<tr>")
			for i, el := range n.headings {
				sb.WriteString("<th align=\"")
				sb.WriteString(n.alignment[i])
				sb.WriteString("\">")
				itemText := ""
				for _, text := range el {
					itemText = itemText + render(text)
				}
				sb.WriteString(itemText)
				sb.WriteString("</th>")
			}
			sb.WriteString("</tr>\n")
			sb.WriteString("</thead>\n")
			sb.WriteString("<tbody>\n")
			for _, row := range n.rows {
				sb.WriteString("<tr>")
				for i, el := range row {
					sb.WriteString("<td align=\"")
					sb.WriteString(n.alignment[i])
					sb.WriteString("\">")
					itemText := ""
					for _, text := range el {
						itemText = itemText + render(text)
					}
					sb.WriteString(itemText)
					sb.WriteString("</td>")
				}
				sb.WriteString("</tr>\n")
			}
			sb.WriteString("</tbody>\n")
			sb.WriteString("</table>\n")
		case mdText:
			return n.text
		default:
			panic("unhandled case " + reflect.TypeOf(n).String())
		}
		return sb.String()
	}
	return render
}

var nonAlphanumericRegex = regexp.MustCompile(`[^a-z0-9]+`)
var crosslinkRegex = regexp.MustCompile(`^[a-zA-Z0-9_ .-]+\.(?:md|markdown)(?:#[a-zA-Z0-9_-]+)?$`)

// We assume this is a filename of the form `My file.md` or `My file.md#anchor`,
// as verified using the regex defined above.
func slugifyCrosslinkfunc(value string) string {
	if ix := strings.Index(value, "#"); ix != -1 {
		return slugify(value[0:ix]) + value[ix:]
	}
	return slugify(value)
}

func slugify(value string) string {
	s := value[0 : len(value)-3]
	s = strings.ToLower(s)
	s = strings.TrimSpace(s)
	s = nonAlphanumericRegex.ReplaceAllString(s, "-")
	s = strings.Trim(s, "-")
	return "#" + s
}

// An enum for styles.
type mdStyle int

const (
	stParagraph mdStyle = iota
	stBold
	stItalic
	stInline
	stList
	stListItem
	stBlockQuote
	stH1
	stH2
	stH3
	stH4
	stRed
	stYellow
	stGreen
	stCyan
	stBlue
	stPurple
	stLineBreak
)

var defaultSettings = map[mdStyle]func(string) string{
	stParagraph: Paragraph,
	stBold:      Bold,
	stItalic:    Italic,
	stInline:    InlineCode,
	stRed:       Red,
	stYellow:    Yellow,
	stGreen:     Green,
	stCyan:      Cyan,
	stBlue:      Blue,
	stPurple:    Purple,
	stList:      List,
	stListItem:  ListItem,
}

func merge(maps ...map[mdStyle]func(string) string) map[mdStyle]func(string) string {
	merged := map[mdStyle]func(string) string{}
	for _, M := range maps {
		for k, v := range M {
			merged[k] = v
		}
	}
	return merged
}
