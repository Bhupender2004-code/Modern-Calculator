/* NovaCalc - a small calculator with a safe recursive-descent expression parser. */
(() => {
  'use strict';

  const STORAGE_KEYS = {
    history: 'novacalc-history-v1',
    theme: 'novacalc-theme-v1'
  };

  const expressionDisplay = document.getElementById('expression-display');
  const resultDisplay = document.getElementById('result-display');
  const messageDisplay = document.getElementById('message');
  const keypad = document.getElementById('keypad');
  const historyList = document.getElementById('history-list');
  const historyEmpty = document.getElementById('history-empty');
  const clearHistoryButton = document.getElementById('clear-history');
  const copyButton = document.getElementById('copy-result');
  const themeToggle = document.getElementById('theme-toggle');
  const toast = document.getElementById('toast');

  let expression = '';
  let previewValue = null;
  let displayedResult = '0';
  let justEvaluated = false;
  let completedExpression = '';
  let history = loadHistory();
  let toastTimeout = null;

  function loadHistory() {
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.history) || '[]');
      return Array.isArray(stored) ? stored.filter(item => item && typeof item.expression === 'string' && typeof item.result === 'string').slice(0, 30) : [];
    } catch {
      return [];
    }
  }

  function saveHistory() {
    try { localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history.slice(0, 30))); }
    catch { showToast('History could not be saved in this browser.'); }
  }

  function cleanNumber(value) {
    if (!Number.isFinite(value)) throw new Error('That result is outside the supported number range.');
    if (Object.is(value, -0) || Math.abs(value) < 1e-13) return 0;
    // Reduce familiar floating-point artifacts while retaining useful precision.
    return Number.parseFloat(value.toPrecision(12));
  }

  function numberToString(value) {
    const clean = cleanNumber(value);
    if (clean === 0) return '0';
    const abs = Math.abs(clean);
    if (abs >= 1e12 || abs < 1e-8) {
      return clean.toExponential(8)
        .replace(/(\.\d*?[1-9])0+e/, '$1e')
        .replace(/\.0+e/, 'e')
        .replace('e+', 'e')
        .replace(/e(-?)0+(\d+)/, 'e$1$2');
    }
    return String(clean);
  }

  function formatNumber(value) {
    const raw = numberToString(value);
    if (raw.includes('e')) return raw;
    const [whole, decimal] = raw.split('.');
    const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return decimal === undefined ? grouped : `${grouped}.${decimal}`;
  }

  function prettifyExpression(value) {
    return value.replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−');
  }

  function tokenize(source) {
    const tokens = [];
    let index = 0;
    while (index < source.length) {
      const char = source[index];
      if (/\s/.test(char)) { index += 1; continue; }
      if ('+-*/()%'.includes(char)) { tokens.push({ type: char, value: char }); index += 1; continue; }
      if (/[0-9.]/.test(char)) {
        const start = index;
        let dots = 0;
        while (index < source.length && /[0-9.]/.test(source[index])) {
          if (source[index] === '.') dots += 1;
          if (dots > 1) throw new Error('A number can only contain one decimal point.');
          index += 1;
        }
        const text = source.slice(start, index);
        if (text === '.') throw new Error('Enter a number before the decimal point.');
        const value = Number(text);
        if (!Number.isFinite(value)) throw new Error('Please enter a valid number.');
        tokens.push({ type: 'number', value });
        continue;
      }
      throw new Error('This expression contains an unsupported character.');
    }
    return tokens;
  }

  /*
   * Grammar:
   * expression := term (('+' | '-') term)*
   * term       := unary (('*' | '/') unary)*
   * unary      := ('+' | '-') unary | postfix
   * postfix    := primary ('%')*
   * primary    := number | '(' expression ')'
   * Percent is a fraction for multiplication/division; for addition/subtraction,
   * it is calculated as a percentage of the value on the left (e.g. 200 + 10% = 220).
   */
  function evaluateExpression(source) {
    const tokens = tokenize(source);
    if (!tokens.length) throw new Error('Enter a calculation first.');
    let cursor = 0;

    const peek = () => tokens[cursor];
    const take = () => tokens[cursor++];

    function parsePrimary() {
      const token = take();
      if (!token) throw new Error('The expression is incomplete.');
      if (token.type === 'number') return { value: token.value, isPercent: false };
      if (token.type === '(') {
        const nested = parseAddSubtract();
        if (!peek() || peek().type !== ')') throw new Error('Add a closing parenthesis.');
        take();
        return { value: nested.value, isPercent: false };
      }
      throw new Error('Expected a number.');
    }

    function parsePostfix() {
      let current = parsePrimary();
      while (peek() && peek().type === '%') {
        take();
        if (current.isPercent) throw new Error('A number can only use one percent sign.');
        current = { value: current.value / 100, isPercent: true };
      }
      return current;
    }

    function parseUnary() {
      if (peek() && (peek().type === '+' || peek().type === '-')) {
        const operator = take().type;
        const operand = parseUnary();
        return { value: operator === '-' ? -operand.value : operand.value, isPercent: operand.isPercent };
      }
      return parsePostfix();
    }

    function parseMultiplyDivide() {
      let left = parseUnary();
      while (peek() && (peek().type === '*' || peek().type === '/')) {
        const operator = take().type;
        const right = parseUnary();
        if (operator === '/') {
          if (right.value === 0) throw new Error('Cannot divide by zero.');
          left = { value: left.value / right.value, isPercent: false };
        } else {
          left = { value: left.value * right.value, isPercent: false };
        }
      }
      return left;
    }

    function parseAddSubtract() {
      let left = parseMultiplyDivide();
      while (peek() && (peek().type === '+' || peek().type === '-')) {
        const operator = take().type;
        const right = parseMultiplyDivide();
        const rightValue = right.isPercent ? left.value * right.value : right.value;
        left = { value: operator === '+' ? left.value + rightValue : left.value - rightValue, isPercent: false };
      }
      return left;
    }

    const result = parseAddSubtract();
    if (cursor < tokens.length) {
      const next = peek();
      if (next && next.type === ')') throw new Error('There is an extra closing parenthesis.');
      throw new Error('Please check the operators in your expression.');
    }
    return cleanNumber(result.value);
  }

  function isIncomplete(source) {
    if (!source.trim()) return true;
    if (/[+\-*/.]$/.test(source) || /\($/.test(source)) return true;
    const opens = (source.match(/\(/g) || []).length;
    const closes = (source.match(/\)/g) || []).length;
    return opens > closes;
  }

  function setMessage(text, isError = false) {
    messageDisplay.textContent = text;
    messageDisplay.classList.toggle('error', isError);
  }

  function fitResult() {
    resultDisplay.classList.remove('compact', 'tiny');
    const length = resultDisplay.textContent.length;
    if (length > 17) resultDisplay.classList.add('tiny');
    else if (length > 11) resultDisplay.classList.add('compact');
  }

  function updateDisplay() {
    const visibleExpression = justEvaluated && completedExpression ? `${prettifyExpression(completedExpression)} =` : (expression ? prettifyExpression(expression) : '0');
    expressionDisplay.textContent = visibleExpression;

    if (!expression) {
      previewValue = null;
      displayedResult = '0';
      resultDisplay.textContent = '0';
      setMessage('Ready to calculate');
    } else {
      try {
        if (isIncomplete(expression)) {
          previewValue = null;
          displayedResult = '0';
          resultDisplay.textContent = '—';
          setMessage('Continue entering your expression');
        } else {
          previewValue = evaluateExpression(expression);
          displayedResult = numberToString(previewValue);
          resultDisplay.textContent = formatNumber(previewValue);
          setMessage(justEvaluated ? 'Calculation complete' : 'Preview updates as you type');
        }
      } catch (error) {
        previewValue = null;
        displayedResult = '0';
        resultDisplay.textContent = '—';
        const isLikelyIncomplete = /Expected a number|incomplete|closing parenthesis/.test(error.message);
        setMessage(isLikelyIncomplete ? 'Continue entering your expression' : error.message, !isLikelyIncomplete);
      }
    }
    fitResult();
  }

  function startFreshIfNeeded(nextKind) {
    if (!justEvaluated) return;
    if (nextKind === 'operator' || nextKind === 'percent') {
      expression = numberToString(Number(displayedResult));
    } else {
      expression = '';
    }
    justEvaluated = false;
    completedExpression = '';
  }

  function currentNumberSegment() {
    // Include a trailing percent sign in the active token (for C and sign toggle).
    let index = expression.length - 1;
    if (expression[index] === '%') index -= 1;
    while (index >= 0 && /[0-9.]/.test(expression[index])) index -= 1;
    if (index >= 0 && expression[index] === '-' && (index === 0 || '+-*/('.includes(expression[index - 1]))) index -= 1;
    return expression.slice(index + 1);
  }

  function enterDigit(digit) {
    startFreshIfNeeded('digit');
    if (expression.endsWith('%')) return;
    const segment = currentNumberSegment();
    if (segment === '0' && digit === '0') return;
    if (segment === '0' && digit !== '0') expression = expression.slice(0, -1) + digit;
    else if (segment === '-0') expression = expression.slice(0, -1) + digit;
    else expression += digit;
    updateDisplay();
  }

  function enterDecimal() {
    startFreshIfNeeded('digit');
    if (expression.endsWith('%')) return;
    const segment = currentNumberSegment();
    if (segment.includes('.')) return;
    if (!segment || segment === '-') expression += '0.';
    else expression += '.';
    updateDisplay();
  }

  function enterOperator(operator) {
    startFreshIfNeeded('operator');
    if (!expression) {
      if (operator === '-') expression = '-';
      updateDisplay();
      return;
    }
    const last = expression.slice(-1);
    if (last === '(') {
      if (operator === '-') expression += '-';
      updateDisplay();
      return;
    }
    if ('+-*/'.includes(last)) {
      const previous = expression.length > 1 ? expression[expression.length - 2] : '';
      const trailingUnaryMinus = last === '-' && '+-*/('.includes(previous);
      if (trailingUnaryMinus) {
        if (operator === '-') expression = expression.slice(0, -1);
        else if (previous === '(') expression = expression.slice(0, -1);
        else expression = expression.slice(0, -2) + operator;
      } else if (operator === '-' && last !== '-') {
        expression += '-';
      } else {
        expression = expression.slice(0, -1) + operator;
      }
    } else if (last === '.') {
      expression += `0${operator}`;
    } else if (last === '%') {
      expression += operator;
    } else {
      expression += operator;
    }
    updateDisplay();
  }

  function enterPercent() {
    startFreshIfNeeded('percent');
    if (!expression || !/[0-9)%]$/.test(expression)) return;
    if (expression.endsWith('%')) return;
    expression += '%';
    updateDisplay();
  }

  function toggleSign() {
    startFreshIfNeeded('operator');
    if (!expression) {
      expression = '-';
      updateDisplay();
      return;
    }
    if (expression.endsWith('-') && expression.length > 1 && '+-*/'.includes(expression[expression.length - 2])) {
      expression = expression.slice(0, -1);
      updateDisplay();
      return;
    }
    if (/[+*/]$/.test(expression)) {
      expression += '-';
      updateDisplay();
      return;
    }
    const segment = currentNumberSegment();
    if (!segment) return;
    const start = expression.length - segment.length;
    if (segment.startsWith('-')) expression = expression.slice(0, start) + segment.slice(1);
    else expression = expression.slice(0, start) + '-' + segment;
    updateDisplay();
  }

  function clearEntry() {
    if (justEvaluated) {
      expression = '';
      completedExpression = '';
      justEvaluated = false;
      updateDisplay();
      return;
    }
    if (!expression) return;
    const segment = currentNumberSegment();
    if (segment) expression = expression.slice(0, expression.length - segment.length);
    else if (/[+*/-]$/.test(expression)) expression = expression.slice(0, -1);
    updateDisplay();
  }

  function deleteLast() {
    if (justEvaluated) {
      expression = numberToString(Number(displayedResult));
      completedExpression = '';
      justEvaluated = false;
    } else {
      expression = expression.slice(0, -1);
    }
    updateDisplay();
  }

  function allClear() {
    expression = '';
    previewValue = null;
    displayedResult = '0';
    completedExpression = '';
    justEvaluated = false;
    updateDisplay();
  }

  function calculate() {
    if (!expression || isIncomplete(expression)) {
      setMessage('Enter a complete expression first.', true);
      return;
    }
    try {
      const source = expression;
      const result = evaluateExpression(source);
      const resultString = numberToString(result);
      history.unshift({ expression: source, result: resultString, time: Date.now() });
      history = history.slice(0, 30);
      saveHistory();
      renderHistory();
      completedExpression = source;
      expression = resultString;
      displayedResult = resultString;
      previewValue = result;
      justEvaluated = true;
      updateDisplay();
      setMessage('Calculation complete');
    } catch (error) {
      setMessage(error.message, true);
      showToast(error.message);
    }
  }

  function renderHistory() {
    historyList.replaceChildren();
    if (!history.length) {
      historyList.appendChild(historyEmpty);
      historyEmpty.hidden = false;
      return;
    }
    historyEmpty.hidden = true;
    history.slice(0, 30).forEach(item => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'history-item';
      button.setAttribute('aria-label', `Use result ${item.result} from ${item.expression}`);
      const expressionText = document.createElement('span');
      expressionText.className = 'history-expression';
      expressionText.textContent = prettifyExpression(item.expression);
      const resultText = document.createElement('span');
      resultText.className = 'history-result';
      resultText.textContent = `= ${formatNumber(Number(item.result))}`;
      button.append(expressionText, resultText);
      button.addEventListener('click', () => {
        expression = item.result;
        displayedResult = item.result;
        completedExpression = '';
        justEvaluated = false;
        updateDisplay();
        showToast('Result added to calculator.');
      });
      historyList.appendChild(button);
    });
  }

  function showToast(text) {
    toast.textContent = text;
    toast.classList.add('show');
    window.clearTimeout(toastTimeout);
    toastTimeout = window.setTimeout(() => toast.classList.remove('show'), 2100);
  }

  async function copyResult() {
    if (previewValue === null) {
      showToast('Complete a valid calculation before copying.');
      return;
    }
    const value = numberToString(previewValue);
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value);
      } else {
        const helper = document.createElement('textarea');
        helper.value = value;
        helper.setAttribute('readonly', '');
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.appendChild(helper);
        helper.select();
        const copied = document.execCommand('copy');
        helper.remove();
        if (!copied) throw new Error('Clipboard access is unavailable.');
      }
      showToast('Result copied to clipboard.');
    } catch {
      showToast('Could not copy. Check your browser permissions.');
    }
  }

  function applyTheme(theme) {
    const light = theme === 'light';
    document.body.classList.toggle('light-theme', light);
    themeToggle.setAttribute('aria-label', light ? 'Switch to dark theme' : 'Switch to light theme');
    try { localStorage.setItem(STORAGE_KEYS.theme, light ? 'light' : 'dark'); } catch { /* Theme still works for this session. */ }
  }

  function handleInput(value) {
    if (/^\d$/.test(value)) enterDigit(value);
    else if (value === '.') enterDecimal();
    else if ('+-*/'.includes(value)) enterOperator(value);
    else if (value === '%') enterPercent();
  }

  keypad.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    button.classList.add('pressed');
    window.setTimeout(() => button.classList.remove('pressed'), 120);
    if (button.dataset.action) {
      const actions = {
        'all-clear': allClear,
        'clear-entry': clearEntry,
        delete: deleteLast,
        sign: toggleSign,
        equals: calculate
      };
      actions[button.dataset.action]?.();
    } else if (button.dataset.value !== undefined) {
      handleInput(button.dataset.value);
    }
  });

  document.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key;
    if (/^\d$/.test(key) || ['+', '-', '*', '/', '%', '.'].includes(key)) {
      event.preventDefault();
      handleInput(key);
      const target = [...keypad.querySelectorAll('button')].find(button => button.dataset.value === key);
      if (target) {
        target.classList.add('pressed');
        window.setTimeout(() => target.classList.remove('pressed'), 110);
      }
    } else if (key === 'Enter' || key === '=') {
      event.preventDefault();
      calculate();
    } else if (key === 'Backspace') {
      event.preventDefault();
      deleteLast();
    } else if (key === 'Escape') {
      event.preventDefault();
      allClear();
    }
  });

  clearHistoryButton.addEventListener('click', () => {
    if (!history.length) return;
    history = [];
    saveHistory();
    renderHistory();
    showToast('Calculation history cleared.');
  });

  copyButton.addEventListener('click', copyResult);
  themeToggle.addEventListener('click', () => {
    applyTheme(document.body.classList.contains('light-theme') ? 'dark' : 'light');
  });

  try { applyTheme(localStorage.getItem(STORAGE_KEYS.theme) || 'dark'); }
  catch { applyTheme('dark'); }
  renderHistory();
  updateDisplay();
})();
