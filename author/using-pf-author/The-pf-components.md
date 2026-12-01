## Introduction

A Pipefish book can of course contain components which know how to display Pipefish code, or how to run it, or both. Such components have been given names beginning with `pf-`: `pf-editor`, `pf-service`, `pf-tui`, etc.

As JavaScript components with attributes and methods they are [described in the main Pipefish documentation](i-havent-actually-done-this-yet). Here they are described only in their role as components in the web framework, where most their JavaScript API is hidden from you.

## pf-service

This is a non-visual component which can be used to power widgets in the page when you don't need to be able to see either the code or the tui.

## pf-reader

Displays files in tabs, displaying Pipefish (`.pf`) files correctly highlighted, and also capable of displaying raw or rendered `.md` files, `.bmp`, `.jpg`, and `.png` files, `.txt` files, etc.

## pf-editor

This adds to the features of `pf-reader` by letting you create, edit, and delete files in the [virtual file system](The-virtual-file-system.md).

## pf-coder

This contains a `pf-editor` and a `pf-service`, rebuilding the service when the code is changed in the editor.

## pf-tui

Allows access to a service via a TUI.

## pf-ide

This is a `pf-coder` with a `pf-tui`, so you can edit the code, have the service automatically rebuild, and query the resulting service via the TUI.

