package text

import (
	"strings"
	"unicode/utf8"

	"github.com/tim-hardcastle/pipefish/source/dtypes"
)

type mdMode int

const (
	mdUnassigned mdMode = iota
	mdGettingParagraph
	mdGettingCodeBlock
	mdGettingBlockQuote
	mdGettingList
	mdGettingHeading
	mdGettingAlert
	mdGettingTable
)

// As a pre-processing step, this inserts '⏎' characters where we need to insert a line break.
func Justify(width int, text string) string {
	if width <= 0 {
		return text
	}
	word := ""
	line := ""
	justifiedText := ""
	textLength := utf8.RuneCount([]byte(text))
	lineLengthCount := 0
	previousRune := '\n'
	textAsRunes := []rune(text)
	consumingCodeBlock := false
	for i, r := range textAsRunes {
		if previousRune == '\n' && r == '`' && i+2 < textLength && textAsRunes[i+1] == '`' &&
			textAsRunes[i+2] == '`' {
			consumingCodeBlock = !consumingCodeBlock
		}
		if consumingCodeBlock {
			justifiedText = justifiedText + string(r)
			previousRune = r
			continue
		}
		if previousRune == '\n' {
			if dtypes.SetOf('+', '-', '*').Contains(r) {
				lineLengthCount = 3
			}
			if r == '>' {
				lineLengthCount = -2
			}
		}
		word = word + string(r)
		if dtypes.SetOf('/', '-', ' ', '\n', ',', '.', ')', ';', ':', '>').Contains(r) || i+1 == textLength {
			wordLength := utf8.RuneCount([]byte(word))
			switch {
			case dtypes.SetOf("<R>", "<Y>", "<G>", "<C>", "<B>", "<P>", "<0>").Contains(word):
				line = line + word
			case lineLengthCount+wordLength <= width:
				line = line + word
				lineLengthCount = lineLengthCount + wordLength
			case Tail(word, "<0>"):
				line = line + word
				lineLengthCount = lineLengthCount + wordLength - 3
			default:
				justifiedText = justifiedText + line + "⏎"
				line = word
				lineLengthCount = wordLength
			}
			word = ""
		}
		previousRune = r
	}
	justifiedText = justifiedText + line
	return justifiedText
}

// *****************************************************
// * The block parser.                                *
// *****************************************************

func Parse(raw string) mdDocument {
	lines := strings.Split(raw, "\n")
	docNodes := []mdNode{}
	accumulator := []string{}
	mode := mdUnassigned
	metadata := ""
	alertFlavor := ""
mainloop:
	for i := range len(lines) + 1 {
		line := ""
		if i < len(lines) {
			line = lines[i]
		}
		newMode := mdGettingParagraph
		if mode == mdGettingCodeBlock {
			newMode = mode
		}
		switch {
		case Head(line, "```"):
			if mode == mdGettingCodeBlock {
				newMode = mdUnassigned
			} else {
				metadata = line[3:]
				newMode = mdGettingCodeBlock
			}
		case mode == mdGettingCodeBlock:
			// Then we want to ignore the other cases.
		case line == "" && !(mode == mdGettingCodeBlock):
			newMode = mdUnassigned
		case Head(line, "#"):
			newMode = mdGettingHeading
		case Head(line, "* ") || Head(line, "- ") || Head(line, "+ "):
			newMode = mdGettingList
		case Head(line, "> [!NOTE]") || Head(line, "> [!TIP]") || Head(line, "> [!IMPORTANT]") ||
			Head(line, "> [!WARNING]") || Head(line, "> [!CAUTION]"):
			trimmedLine := strings.TrimSpace(line)
			alertFlavor = strings.ToLower(trimmedLine[4 : len(trimmedLine)-1])
			newMode = mdGettingAlert
		case Head(line, "> "):
			if mode == mdGettingAlert {
				newMode = mdGettingAlert
			} else {
				newMode = mdGettingBlockQuote
			}
		case Head(line, "| "):
			newMode = mdGettingTable
		}
		if newMode == mode {
			if mode == mdGettingCodeBlock && Head(line, "\\```") {
				line = line[1:]
			}
			accumulator = append(accumulator, line)
			continue mainloop
		}
		// So if we're here, we've switched from one sort of block to another.
		if len(accumulator) > 0 {
			// Then we can emit the appropriate old block.
			switch mode {
			case mdGettingHeading:
				docNodes = append(docNodes, makeHeading(accumulator))
			case mdGettingParagraph:
				docNodes = append(docNodes, makeParagraph(accumulator))
			case mdGettingCodeBlock:
				tag := metadata
				flags := ""
				ix := strings.Index(metadata, " ")
				if ix != -1 {
					tag = metadata[:ix]
					flags = metadata[ix+1:]
				}
				docNodes = append(docNodes, makeCodeBlock(tag, flags, accumulator))
				metadata = ""
			case mdGettingBlockQuote:
				docNodes = append(docNodes, makeQuote(accumulator))
			case mdGettingAlert:
				docNodes = append(docNodes, makeAlert(alertFlavor, accumulator))
			case mdGettingList:
				docNodes = append(docNodes, makeList(accumulator))
			case mdGettingTable:
				docNodes = append(docNodes, makeTable(accumulator))
			}
		}

		// And we start a new block
		if Head(line, "```") { // We discard code block fences.
			accumulator = []string{}
		} else { // Otherwise the line that marked the end of the old block is the start of the new one.
			accumulator = []string{line}
		}
		mode = newMode
	}
	return mdDocument{docNodes}
}

func makeParagraph(lines []string) mdParagraph {
	ip := newInlineParser(strings.Join(lines, " "))
	return mdParagraph{ip.parseAll()}
}

func makeHeading(lines []string) mdHeading {
	heading := strings.Join(lines, " ")
	level := 0
	var ch rune
	for _, ch = range heading {
		if ch != '#' {
			break
		}
		level = level + 1
	}
	i := level
	for ; i < len(heading) && heading[i] == ' '; i++ {
	}
	ip := newInlineParser(heading[i:])
	return mdHeading{level, ip.parseAll()}
}

func makeCodeBlock(codeTag string, flags string, lines []string) mdCodeBlock {
	return mdCodeBlock{codeTag, flags, lines}
}

func makeQuote(lines []string) mdBlockQuote {
	quote := ""
	sep := ""
	for _, line := range lines {
		quote = quote + sep + line[2:]
		sep = " "
	}
	ip := newInlineParser(quote)
	return mdBlockQuote{ip.parseAll()}
}

func makeList(lines []string) mdList {
	items := []mdNode{}
	for _, line := range lines {
		ip := newInlineParser(line[2:])
		lineItems := ip.parseAll()
		items = append(items, mdListItem{lineItems})
	}
	return mdList{items}
}

func makeAlert(flavor string, lines []string) mdAlert {
	note := ""
	sep := ""
	for _, line := range lines[1:] {
		note = note + sep + line[2:]
		sep = " "
	}
	ip := newInlineParser(note)
	return mdAlert{flavor, ip.parseAll()}
}

func makeTable(lines []string) mdTable {
	header := parseColumns(lines[0])
	alignments := []string{}
	for _, el := range getColumns(lines[1]) {
		thingToAdd := "left"
		switch {
		case el[0] == ':' && el[len(el)-1] == ':':
			thingToAdd = "center"
		case el[len(el)-1] == ':':
			thingToAdd = "right"
		}
		alignments = append(alignments, thingToAdd)
	}
	rows := [][][]mdNode{}
	for _, line := range lines[2:] {
		rows = append(rows, parseColumns(line))
	}
	return mdTable{header, alignments, rows}
}

func getColumns(line string) []string {
	return strings.Split(strings.Trim(line, "|"), "|")
}

func parseColumns(line string) [][]mdNode {
	elements := getColumns(line)
	result := [][]mdNode{}
	for _, el := range elements {
		ip := newInlineParser(el)
		result = append(result, ip.parseAll())
	}
	return result
}

// *****************************************************
// * The inline parser.                                *
// *****************************************************

type inlineParser struct {
	line    string // The thing being parsed.
	pos     int    // The position of the parser in the string being parsed.
	escaped bool   // Whether the last character was a `\`.
}

type parserMode int

const (
	pmNone parserMode = iota
	pmText
	pmBold
	pmItalic
	pmCaption
	pmRed
	pmYellow
	pmGreen
	pmCyan
	pmBlue
	pmPurple
)

var stopAt = map[parserMode][]string{
	pmText:    {"**", "*", "`", "[", "<R>", "<Y>", "<G>", "<C>", "<B>", "<P>"},
	pmBold:    {"**"},
	pmItalic:  {"*"},
	pmCaption: {"]"},
	pmRed:     {"<0>"},
	pmYellow:  {"<0>"},
	pmGreen:   {"<0>"},
	pmCyan:    {"<0>"},
	pmBlue:    {"<0>"},
	pmPurple:  {"<0>"},
}

func (ip *inlineParser) parseAll() []mdNode {
	result := []mdNode{}
	for !ip.done() {
		result = append(result, ip.parse(pmNone)...)
	}
	return result
}

func (ip *inlineParser) parse(pM parserMode) []mdNode {
	txt := []byte{}
	for {
		if ip.done() {
			return []mdNode{mdText{string(txt)}}
		}
		r := ip.char()
		if ip.escaped && !((r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9')) {
			txt = append(txt[:len(txt)-1], r)
			ip.next()
			ip.escaped = false
		}

		// Inline code is handled differently since it doesn't get bold or italics or colors
		// in it.
		if pM == pmNone && ip.char() == '`' {
			return append([]mdNode{ip.parseInlineCode()}, ip.parse(pmNone)...)
		}
		if (pM == pmNone || pM == pmItalic) && ip.headIs("**") {
			ip.skip(2)
			bolded := ip.parse(pmBold)
			ip.skip(2)
			return []mdNode{mdFormat{stBold, bolded}}
		}
		if (pM == pmNone && ip.headIs("*")) ||
			(pM == pmBold && ip.headIs("*") && !ip.headIs("**")) {
			ip.next()
			italicized := ip.parse(pmItalic)
			ip.next()
			return []mdNode{mdFormat{stItalic, italicized}}
		}
		if pM == pmNone && ip.headIs("[") {
			ip.next()
			potentialCaption := ip.parse(pmCaption)
			if ip.headIs("](") { // Then it is actually a caption.
				ip.next()
				ip.next()
				link := []byte{}
				for ; !(ip.done() || ip.char() == ')'); ip.next() {
					link = append(link, ip.char())
				}
				ip.next()
				return []mdNode{mdLink{string(link), potentialCaption}}
			}
			// Otherwise it was just text that had a `[` in it.
			return append([]mdNode{mdText{"["}}, potentialCaption...)
		}
		if pM == pmNone && ip.headIs("<R>") {
			ip.next()
			ip.next()
			ip.next()
			coloredText := ip.parse(pmRed)
			if ip.headIs("<0>") {
				ip.skip(3)
			}
			return []mdNode{mdFormat{stRed, coloredText}}
		}
		if pM == pmNone && ip.headIs("<Y>") {
			ip.next()
			ip.next()
			ip.next()
			coloredText := ip.parse(pmYellow)
			if ip.headIs("<0>") {
				ip.skip(3)
			}
			return []mdNode{mdFormat{stYellow, coloredText}}
		}
		if pM == pmNone && ip.headIs("<G>") {
			ip.next()
			ip.next()
			ip.next()
			coloredText := ip.parse(pmGreen)
			if ip.headIs("<0>") {
				ip.skip(3)
			}
			return []mdNode{mdFormat{stGreen, coloredText}}
		}
		if pM == pmNone && ip.headIs("<C>") {
			ip.next()
			ip.next()
			ip.next()
			coloredText := ip.parse(pmCyan)
			if ip.headIs("<0>") {
				ip.skip(3)
			}
			return []mdNode{mdFormat{stCyan, coloredText}}
		}
		if pM == pmNone && ip.headIs("<B>") {
			ip.next()
			ip.next()
			ip.next()
			coloredText := ip.parse(pmBlue)
			if ip.headIs("<0>") {
				ip.skip(3)
			}
			return []mdNode{mdFormat{stBlue, coloredText}}
		}
		if pM == pmNone && ip.headIs("<P>") {
			ip.next()
			ip.next()
			ip.next()
			coloredText := ip.parse(pmPurple)
			if ip.headIs("<0>") {
				ip.skip(3)
			}
			return []mdNode{mdFormat{stPurple, coloredText}}
		}

		if pM == pmNone {
			pM = pmText
		}

		// If we've hit some closing item we were looking for, then we return the text we
		// accumulated as `mdText`, which may then be wrapped in something else by the caller.
		if upTo, ok := stopAt[pM]; ok {
			for _, limit := range upTo {
				if ip.headIs(limit) && !(pM == pmItalic && ip.headIs("**")) {
					return []mdNode{mdText{string(txt)}}
				}
			}
		}
		txt = append(txt, ip.char())
		ip.next()
	}
}

func (ip *inlineParser) parseInlineCode() mdInlineCode {
	code := []byte{}
	ip.next()
	for !ip.done() {
		println("* ", ip.char())
		if ip.char() == '`' {
			if ip.escaped {
				code = append(code[:len(code)-1], '`')
				ip.next()
				continue
			}
			ip.next()
			break
		}
		if ip.char() == '\\' {
			esc := ip.escaped
			ip.next()
			if esc {
				ip.escaped = false
				code = append(code, '\\')
			}
			continue
		}
		code = append(code, ip.char())
		ip.next()
	}
	return mdInlineCode{string(code)}
}

func (ip *inlineParser) done() bool {
	return ip.pos >= len(ip.line)
}

func (ip *inlineParser) char() byte {
	return ip.line[ip.pos]
}

func (ip *inlineParser) next() {
	ip.escaped = ip.line[ip.pos] == 92 
	ip.pos = ip.pos + 1
}

func (ip *inlineParser) skip(i int) {
	ip.pos = ip.pos + i
}

func (ip *inlineParser) headIs(s string) bool {
	upperBound := ip.pos + len(s)
	return upperBound < len(ip.line) && ip.line[ip.pos:upperBound] == s
}

func newInlineParser(raw string) inlineParser {
	return inlineParser{raw, 0, false}
}
