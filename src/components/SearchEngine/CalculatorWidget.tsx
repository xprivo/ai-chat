import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Delete } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';

interface CalculatorWidgetProps {
  initialExpression?: string;
}

type ButtonType = 'number' | 'operator' | 'special' | 'equals' | 'clear' | 'fn';

interface CalcButton {
  label: string;
  value: string;
  type: ButtonType;
  wide?: boolean;
} 

const MAIN_BUTTONS: CalcButton[][] = [
  [
    { label: 'AC', value: 'AC', type: 'clear' },
    { label: '+/-', value: 'negate', type: 'special' },
    { label: '%', value: '%', type: 'special' },
    { label: '÷', value: '/', type: 'operator' },
  ],
  [
    { label: '7', value: '7', type: 'number' },
    { label: '8', value: '8', type: 'number' },
    { label: '9', value: '9', type: 'number' },
    { label: '×', value: '*', type: 'operator' },
  ],
  [
    { label: '4', value: '4', type: 'number' },
    { label: '5', value: '5', type: 'number' },
    { label: '6', value: '6', type: 'number' },
    { label: '−', value: '-', type: 'operator' },
  ],
  [
    { label: '1', value: '1', type: 'number' },
    { label: '2', value: '2', type: 'number' },
    { label: '3', value: '3', type: 'number' },
    { label: '+', value: '+', type: 'operator' },
  ],
  [
    { label: '0', value: '0', type: 'number', wide: true },
    { label: '.', value: '.', type: 'number' },
    { label: '=', value: '=', type: 'equals' },
  ],
];

const SCI_BUTTONS: CalcButton[][] = [
  [
    { label: '(', value: '(', type: 'fn' },
    { label: ')', value: ')', type: 'fn' },
    { label: 'x²', value: 'sq', type: 'fn' },
    { label: '√', value: 'sqrt', type: 'fn' },
  ],
  [
    { label: 'sin', value: 'sin', type: 'fn' },
    { label: 'cos', value: 'cos', type: 'fn' },
    { label: 'tan', value: 'tan', type: 'fn' },
    { label: 'π', value: 'pi', type: 'fn' },
  ],
  [
    { label: 'log', value: 'log', type: 'fn' },
    { label: 'ln', value: 'ln', type: 'fn' },
    { label: 'xⁿ', value: 'pow', type: 'fn' },
    { label: '1/x', value: 'inv', type: 'fn' },
  ],
];

const OPERATORS = ['+', '-', '*', '/'];
const DISPLAY_OPERATORS: Record<string, string> = { '*': '×', '/': '÷', '-': '−' };

function calc(expr: string): number {
  return new Function('Math', `"use strict"; return (${expr});`)(Math) as number;
}

function toEvalExpr(tokens: Token[]): string {
  return tokens.map(t => {
    if (t.type === 'fn') return t.value + '(';
    if (t.type === 'op') return t.value;
    if (t.type === 'num') return t.value;
    if (t.type === 'lparen') return '(';
    if (t.type === 'rparen') return ')';
    if (t.type === 'pi') return String(Math.PI);
    if (t.type === 'pow') return '**';
    return t.value;
  }).join('');
}

function toDisplayExpr(tokens: Token[]): string {
  return tokens.map(t => {
    if (t.type === 'fn') return t.label + '(';
    if (t.type === 'op') return DISPLAY_OPERATORS[t.value] ?? t.value;
    if (t.type === 'num') return t.value;
    if (t.type === 'lparen') return '(';
    if (t.type === 'rparen') return ')';
    if (t.type === 'pi') return 'π';
    if (t.type === 'pow') return '^';
    return t.value;
  }).join('');
}

type TokenType = 'num' | 'op' | 'fn' | 'lparen' | 'rparen' | 'pi' | 'pow';

interface Token {
  type: TokenType;
  value: string;
  label: string;
}

function numToken(v: string): Token { return { type: 'num', value: v, label: v }; }
function opToken(v: string): Token { return { type: 'op', value: v, label: DISPLAY_OPERATORS[v] ?? v }; }
function fnToken(fn: string, label: string): Token { return { type: 'fn', value: fn, label }; }
function lparenToken(): Token { return { type: 'lparen', value: '(', label: '(' }; }
function rparenToken(): Token { return { type: 'rparen', value: ')', label: ')' }; }
function piToken(): Token { return { type: 'pi', value: String(Math.PI), label: 'π' }; }
function powToken(): Token { return { type: 'pow', value: '**', label: '^' }; }

function formatResult(num: number): string {
  if (!isFinite(num)) return 'Error';
  const abs = Math.abs(num);
  if (abs >= 1e15 || (abs < 1e-10 && abs > 0)) return num.toExponential(6);
  return parseFloat(num.toPrecision(12)).toString();
}

function formatDisplay(val: string, t: (key: string) => string): string {
  if (!val || val === 'Error') return val === 'Error' ? t('calculator_error') : '0';
  const parts = val.split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F');
  return parts.join('.');
}

function parseInitialExpr(raw: string): Token[] | null {
  try {
    const s = raw
      .replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-')
      .replace(/,/g, '.').replace(/\s+/g, '');
    if (!s) return null;

    const tokens: Token[] = [];
    let i = 0;
    while (i < s.length) {
      if (/\d/.test(s[i]) || (s[i] === '.' && /\d/.test(s[i + 1] ?? ''))) {
        let num = '';
        while (i < s.length && (/\d/.test(s[i]) || s[i] === '.')) { num += s[i++]; }
        tokens.push(numToken(num));
      } else if (s[i] === 'π') {
        tokens.push(piToken()); i++;
      } else if (OPERATORS.includes(s[i])) {
        tokens.push(opToken(s[i])); i++;
      } else if (s[i] === '*' && s[i + 1] === '*') {
        tokens.push(powToken()); i += 2;
      } else if (s[i] === '(') {
        tokens.push(lparenToken()); i++;
      } else if (s[i] === ')') {
        tokens.push(rparenToken()); i++;
      } else if (s.slice(i).match(/^sqrt\(/i)) {
        tokens.push(fnToken('Math.sqrt', '√')); i += 5;
      } else if (s.slice(i).match(/^sin\(/i)) {
        tokens.push(fnToken('Math.sin', 'sin')); i += 4;
      } else if (s.slice(i).match(/^cos\(/i)) {
        tokens.push(fnToken('Math.cos', 'cos')); i += 4;
      } else if (s.slice(i).match(/^tan\(/i)) {
        tokens.push(fnToken('Math.tan', 'tan')); i += 4;
      } else if (s.slice(i).match(/^log\(/i)) {
        tokens.push(fnToken('Math.log10', 'log')); i += 4;
      } else if (s.slice(i).match(/^ln\(/i)) {
        tokens.push(fnToken('Math.log', 'ln')); i += 3;
      } else if (s[i] === '√') {
        tokens.push(fnToken('Math.sqrt', '√')); i++;
      } else {
        i++;
      }
    }
    return tokens.length > 0 ? tokens : null;
  } catch {
    return null;
  }
}

function tryEval(tokens: Token[]): string | null {
  try {
    const expr = toEvalExpr(tokens);
    if (!expr.trim()) return null;
    const result = calc(expr);
    if (result === null || result === undefined || !isFinite(result)) return null;
    return formatResult(result);
  } catch {
    return null;
  }
}

export function CalculatorWidget({ initialExpression }: CalculatorWidgetProps) {
  const { t } = useTranslation();
  const [tokens, setTokens] = useState<Token[]>([]);
  const [result, setResult] = useState<string>('0');
  const [committed, setCommitted] = useState(false);
  const [history, setHistory] = useState('');
  const [showSci, setShowSci] = useState(false);

  useEffect(() => {
    if (!initialExpression?.trim()) return;
    const parsed = parseInitialExpr(initialExpression.trim());
    if (!parsed) return;
    const res = tryEval(parsed);
    setHistory(toDisplayExpr(parsed));
    if (res !== null) {
      setResult(res);
      setTokens([numToken(res)]);
      setCommitted(true);
    } else {
      setTokens(parsed);
      setResult(toDisplayExpr(parsed));
      setCommitted(false);
    }
  }, [initialExpression]);

  const liveResult = useMemo(() => tryEval(tokens), [tokens]);

  const lastToken = tokens[tokens.length - 1];
  const lastType = lastToken?.type;

  const displayValue = useMemo(() => {
    if (tokens.length === 0) return result || '0';
    if (committed) return result;
    if (tokens.length === 1 && lastType === 'num') return lastToken.value;
    if (lastType === 'op' || lastType === 'pow') return DISPLAY_OPERATORS[lastToken.value] ?? lastToken.label;
    if (lastType === 'fn') return lastToken.label + '(';
    if (lastType === 'lparen') return '(';
    if (lastType === 'rparen') return liveResult ?? ')';
    if (lastType === 'pi') return 'π';
    return lastToken?.value ?? '0';
  }, [tokens, committed, result, lastToken, lastType, liveResult]);

  const expressionDisplay = useMemo(() => {
    if (committed || tokens.length <= 1) return '';
    return toDisplayExpr(tokens);
  }, [tokens, committed]);

  const handlePress = useCallback((btn: CalcButton) => {
    if (btn.value === 'AC') {
      setTokens([]);
      setResult('0');
      setCommitted(false);
      setHistory('');
      return;
    }

    if (btn.value === '=') {
      if (tokens.length === 0) return;
      const res = tryEval(tokens);
      if (res !== null) {
        setHistory(toDisplayExpr(tokens));
        setResult(res);
        setTokens([numToken(res)]);
        setCommitted(true);
      }
      return;
    }

    if (btn.value === 'negate') {
      if (committed) {
        const neg = result.startsWith('-') ? result.slice(1) : '-' + result;
        setResult(neg);
        setTokens([numToken(neg)]);
      } else if (lastType === 'num') {
        const negVal = lastToken.value.startsWith('-') ? lastToken.value.slice(1) : '-' + lastToken.value;
        setTokens(prev => [...prev.slice(0, -1), numToken(negVal)]);
      }
      return;
    }

    if (btn.value === '%') {
      if (lastType === 'num') {
        const pct = parseFloat(lastToken.value) / 100;
        setTokens(prev => [...prev.slice(0, -1), numToken(String(pct))]);
      } else if (committed) {
        const pct = parseFloat(result) / 100;
        setResult(String(pct));
        setTokens([numToken(String(pct))]);
      }
      return;
    }

    if (btn.value === 'sq') {
      const base = committed ? result : (lastType === 'num' ? lastToken.value : null);
      if (base !== null) {
        const expr = `(${base})**2`;
        try {
          const res = formatResult(calc(expr));
          setHistory(`(${base})²`);
          setResult(res);
          setTokens([numToken(res)]);
          setCommitted(true);
        } catch {}
      }
      return;
    }

    if (btn.value === 'sqrt') {
      const base = committed ? result : (lastType === 'num' ? lastToken.value : null);
      if (base !== null) {
        const val = parseFloat(base);
        const res = formatResult(Math.sqrt(val));
        setHistory(`√(${base})`);
        setResult(res);
        setTokens([numToken(res)]);
        setCommitted(true);
      } else {
        if (committed) setCommitted(false);
        setTokens(prev => [...(committed ? [] : prev), fnToken('Math.sqrt', '√')]);
      }
      return;
    }

    if (btn.value === 'inv') {
      const base = committed ? result : (lastType === 'num' ? lastToken.value : null);
      if (base !== null) {
        const val = parseFloat(base);
        if (val === 0) return;
        const res = formatResult(1 / val);
        setHistory(`1/(${base})`);
        setResult(res);
        setTokens([numToken(res)]);
        setCommitted(true);
      }
      return;
    }

    if (btn.value === 'pi') {
      const t = piToken();
      setTokens(prev => committed ? [t] : [...prev, t]);
      setCommitted(false);
      return;
    }

    if (btn.value === 'pow') {
      const base = committed ? tokens : tokens;
      setTokens(prev => committed ? [...prev, powToken()] : [...prev, powToken()]);
      setCommitted(false);
      return;
    }

    if (OPERATORS.includes(btn.value)) {
      const t = opToken(btn.value);
      if (committed) {
        setCommitted(false);
        setTokens(prev => {
          if (prev.length === 0) return [numToken(result), t];
          return [...prev, t];
        });
        return;
      }
      if (lastType === 'op' || lastType === 'pow') {
        setTokens(prev => [...prev.slice(0, -1), t]);
      } else {
        setTokens(prev => [...prev, t]);
      }
      return;
    }

    if (btn.value === '(') {
      const t = lparenToken();
      setTokens(prev => committed ? [t] : [...prev, t]);
      setCommitted(false);
      return;
    }

    if (btn.value === ')') {
      setTokens(prev => [...prev, rparenToken()]);
      setCommitted(false);
      return;
    }

    const fnMap: Record<string, [string, string]> = {
      sin: ['Math.sin', 'sin'],
      cos: ['Math.cos', 'cos'],
      tan: ['Math.tan', 'tan'],
      log: ['Math.log10', 'log'],
      ln: ['Math.log', 'ln'],
    };
    if (fnMap[btn.value]) {
      const [fn, lbl] = fnMap[btn.value];
      const t = fnToken(fn, lbl);
      setTokens(prev => committed ? [t] : [...prev, t]);
      setCommitted(false);
      return;
    }

    if (btn.value === '.') {
      if (committed) {
        setTokens([numToken('0.')]);
        setCommitted(false);
        return;
      }
      if (lastType === 'num') {
        if (lastToken.value.includes('.')) return;
        setTokens(prev => [...prev.slice(0, -1), numToken(lastToken.value + '.')]);
      } else {
        setTokens(prev => [...prev, numToken('0.')]);
      }
      return;
    }

    const digit = btn.value;
    if (committed) {
      setTokens([numToken(digit === '0' ? '0' : digit)]);
      setCommitted(false);
      return;
    }
    if (lastType === 'num') {
      const cur = lastToken.value;
      const newVal = cur === '0' ? digit : cur + digit;
      setTokens(prev => [...prev.slice(0, -1), numToken(newVal)]);
    } else {
      setTokens(prev => [...prev, numToken(digit)]);
    }
  }, [tokens, committed, result, lastToken, lastType]);

  const handleDelete = useCallback(() => {
    if (committed) {
      setTokens([]);
      setResult('0');
      setCommitted(false);
      return;
    }
    if (tokens.length === 0) return;
    const last = tokens[tokens.length - 1];
    if (last.type === 'num' && last.value.length > 1) {
      setTokens(prev => [...prev.slice(0, -1), numToken(last.value.slice(0, -1))]);
    } else {
      setTokens(prev => prev.slice(0, -1));
    }
  }, [tokens, committed]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const k = e.key;
      if (k >= '0' && k <= '9') handlePress({ label: k, value: k, type: 'number' });
      else if (k === '+') handlePress({ label: '+', value: '+', type: 'operator' });
      else if (k === '-') handlePress({ label: '−', value: '-', type: 'operator' });
      else if (k === '*') handlePress({ label: '×', value: '*', type: 'operator' });
      else if (k === '/') { e.preventDefault(); handlePress({ label: '÷', value: '/', type: 'operator' }); }
      else if (k === '%') handlePress({ label: '%', value: '%', type: 'special' });
      else if (k === '.') handlePress({ label: '.', value: '.', type: 'number' });
      else if (k === '(') handlePress({ label: '(', value: '(', type: 'fn' });
      else if (k === ')') handlePress({ label: ')', value: ')', type: 'fn' });
      else if (k === 'Enter' || k === '=') handlePress({ label: '=', value: '=', type: 'equals' });
      else if (k === 'Backspace') handleDelete();
      else if (k === 'Escape') handlePress({ label: 'AC', value: 'AC', type: 'clear' });
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [handlePress, handleDelete]);

  const btnClass = (btn: CalcButton, small = false) => {
    const h = small ? 'h-11' : 'h-14';
    const sz = small ? 'text-sm' : 'text-lg';
    const base = `flex items-center justify-center rounded-2xl ${sz} font-medium transition-all duration-100 active:scale-95 select-none cursor-pointer`;
    if (btn.wide) return `${base} col-span-2 ${h}`;
    switch (btn.type) {
      case 'clear': case 'special':
        return `${base} ${h} bg-gray-200 dark:bg-gray-600 text-gray-800 dark:text-white hover:bg-gray-300 dark:hover:bg-gray-500`;
      case 'operator': case 'equals':
        return `${base} ${h} bg-amber-400 dark:bg-amber-500 text-white hover:bg-amber-300 dark:hover:bg-amber-400 text-xl`;
      case 'fn':
        return `${base} ${h} bg-gray-300 dark:bg-gray-500 text-gray-900 dark:text-white hover:bg-gray-400 dark:hover:bg-gray-400 font-semibold`;
      default:
        return `${base} ${h} bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white hover:bg-gray-200 dark:hover:bg-gray-600`;
    }
  };

  const dispStr = formatDisplay(displayValue, t);
  const fontSize = dispStr.length > 14 ? 'text-xl' : dispStr.length > 10 ? 'text-2xl' : dispStr.length > 7 ? 'text-3xl' : 'text-4xl';

  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl overflow-hidden shadow-sm mt-4 mb-2">
      <div className="bg-gray-900 dark:bg-gray-950 rounded-t-2xl px-5 pt-3 pb-3">
        <div className="flex items-center justify-between mb-1">
          <button
            onClick={() => setShowSci(s => !s)}
            className={`text-xs px-2 py-0.5 rounded-md transition-colors ${showSci ? 'bg-amber-500 text-white' : 'text-gray-500 hover:text-gray-300 bg-gray-800'}`}
          >
            {t('calculator_sci')}
          </button>
          <div className="flex-1 text-right ml-2 min-h-[1.25rem]">
            {history && <p className="text-gray-500 text-sm truncate">{history} =</p>}
            {!history && expressionDisplay && <p className="text-gray-600 text-xs truncate font-mono">{expressionDisplay}</p>}
          </div>
        </div>

        <div className={`text-right text-white font-light ${fontSize} tracking-tight leading-none min-h-[2.5rem] flex items-end justify-end gap-2`}>
          <button onClick={handleDelete} className="text-gray-500 hover:text-gray-300 transition-colors self-center pb-0.5 flex-shrink-0" aria-label={t('calculator_delete_aria')}>
            <Delete size={20} />
          </button>
          <span className="overflow-hidden text-ellipsis whitespace-nowrap max-w-[calc(100%-2.5rem)]">
            {dispStr}
          </span>
        </div>

        {!committed && tokens.length > 1 && liveResult !== null && (
          <div className="text-right text-gray-500 text-sm mt-1">
            = {formatDisplay(liveResult, t)}
          </div>
        )}
      </div>

      <div className="p-3 bg-gray-50 dark:bg-gray-800 space-y-2">
        {showSci && (
          <div className="grid grid-cols-4 gap-2">
            {SCI_BUTTONS.map((row, ri) => row.map((btn, bi) => (
              <button key={`s${ri}-${bi}`} className={btnClass(btn, true)} onClick={() => handlePress(btn)} aria-label={btn.label}>
                {btn.label}
              </button>
            )))}
          </div>
        )}
        <div className="grid grid-cols-4 gap-2">
          {MAIN_BUTTONS.map((row, ri) => row.map((btn, bi) => (
            <button key={`m${ri}-${bi}`} className={btnClass(btn)} onClick={() => handlePress(btn)} aria-label={btn.label}>
              {btn.label}
            </button>
          )))}
        </div>
      </div>
    </div>
  );
}