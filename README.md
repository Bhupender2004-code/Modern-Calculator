# NovaCalc — Modern Calculator

A responsive calculator built with plain HTML, CSS, and JavaScript. It runs directly in a browser and does not need a backend, database, build step, or third-party JavaScript library.

## Run the project

1. Extract the project folder.
2. Open `index.html` in a modern web browser.
3. Start calculating. For local development, you can also open the folder in VS Code and use the Live Server extension.

## Features

- Addition, subtraction, multiplication, division, percentages, decimals, and sign toggle.
- Safe recursive-descent expression parser (does not use `eval()`).
- Standard operator precedence and unary negative numbers.
- Percentage-aware addition/subtraction (for example, `200 + 10%` gives `220`).
- Live result preview, clear entry, all clear, and backspace.
- Keyboard support: digits, `+`, `-`, `*`, `/`, `%`, `.`, `Enter`, `=`, `Backspace`, and `Escape`.
- Calculation history saved in browser storage; click a history item to reuse its result.
- Dark/light theme preference saved in browser storage.
- Copy result to clipboard, responsive layout, accessible labels, and reduced-motion support.

## Notes

- `AC` resets the current calculation. `C` clears the current number entry. `⌫` removes the last entered character.
- For percentage addition/subtraction, the percentage is based on the value immediately to its left. For multiplication/division, a percentage is treated as a fraction.
- History and theme preferences are stored locally in the browser using `localStorage`.
- The Google Fonts stylesheet is an optional visual enhancement; the calculator itself works without it.
