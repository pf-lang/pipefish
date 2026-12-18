## Introduction

A Klee book can contain components which know how to display code, or how to run it, or both. There are six of these.

## The service component

This is a non-visual component which can be used to power widgets in the page when you don't need to be able to see either the code or the tui.

## The reader component

Displays files in tabs, displaying files correctly highlighted if they have an associated language server, and also capable of displaying raw or rendered `.md` files, `.bmp`, `.jpg`, and `.png` files, `.txt` files, etc.

## The editor component

This adds to the features of the reader by letting you create, edit, and delete files in the [virtual file system](The-virtual-file-system.md).

## The coder component

This contains an editor and a service, rebuilding the service when the code is changed in the editor.

## The tui component

Allows access to a service via a TUI. This service may be wrapped in a coder, producing the next component.

## The ide component

This is a coder with a tui, so you can edit the code, have the service automatically rebuild, and query the resulting service via the TUI.

