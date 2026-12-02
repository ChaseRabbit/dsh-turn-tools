/**
 * Turn tools viewer — client half.
 *
 * Registers a `conversation.chat.assistant-actions` entry — the same seat
 * the mnemon plugin uses for its save-to-memory button — so the tools
 * trigger sits in the completed-turn icon actions row, level with the
 * turn-usage pill. The 28px round icon button opens an anchored panel:
 * tool groups render collapsed by default (name + source badge + counts
 * as the scannable summary row); expanding a group reveals each call's
 * details — argument summary, status, seq + duration, absolute clock and
 * step, formatted argument JSON, sub-call and image counts, a longer
 * result preview, and the failure reason with the error identity.
 *
 * Panel design (Operate surface, native to the host stat-dialog skin):
 * fixed type scale (13 title / 12 body / 11.5 detail / 11 meta),
 * 4/8px spacing rhythm, a strict three-column grid per call row,
 * status that never relies on color alone, reduced-motion support, and
 * one authored entrance moment.
 *
 * Data comes from a Conversation Node Definition ("turnTools") that folds
 * `tool/call` + append-surface `tool/result` events per turn and also
 * records the turn's closing assistant message ids, so the
 * assistant-message action can resolve its owning turn and read the
 * published turn data.
 */
window.__ModuleLoader__.load({
  id: 'dsh-turn-tools',
  factory(require) {
    const React = require('react');
    const reactDom = require('react-dom');
    const { useState, useRef, useEffect, useLayoutEffect } = React;
    const h = React.createElement;
    const createPortal = reactDom.createPortal;
    let Tooltip = null;
    try { Tooltip = require('@deepseek-ai/dsh-client-ui-primitives').Tooltip; } catch { /* native title fallback */ }

    const NS = 'turnTools';
    const KIND = 'turnTools';

    const zh = {
      'action.aria': '查看本轮调用的工具及执行详情',
      'panel.title': '本轮工具调用',
      'panel.total': '{calls} 次调用 · {tools} 个工具',
      'panel.failed': '{count} 次失败',
      'panel.running': '{count} 个运行中',
      'meta.error': '失败 {count}',
      'meta.running': '运行中',
      'state.ok': '成功',
      'state.failed': '失败',
      'state.running': '运行中',
      'call.running': '运行中',
      'call.noArgs': '（无参数）',
      'facts.step': '步骤 {step}',
      'facts.subcalls': '子调用 ×{count}',
      'facts.images': '图片 ×{count}',
      'result.image': '[图片 ×{count}]',
      'result.nonText': '[非文本结果]',
      'source.builtin': '内置',
      'source.cordis': 'Cordis 扩展',
      'source.mnemon': 'Mnemon 记忆',
      'source.teams': 'Agent 团队',
      'source.office': 'Office',
      'source.plugin': '插件',
      'source.mcp': 'MCP · {server}',
    };
    const en = {
      'action.aria': 'View the tools called in this turn with execution details',
      'panel.title': 'Tool calls in this turn',
      'panel.total': '{calls} calls · {tools} tools',
      'panel.failed': '{count} failed',
      'panel.running': '{count} running',
      'meta.error': '{count} failed',
      'meta.running': 'running',
      'state.ok': 'succeeded',
      'state.failed': 'failed',
      'state.running': 'running',
      'call.running': 'running',
      'call.noArgs': '(no arguments)',
      'facts.step': 'step {step}',
      'facts.subcalls': 'subcalls ×{count}',
      'facts.images': 'images ×{count}',
      'result.image': '[image ×{count}]',
      'result.nonText': '[non-text result]',
      'source.builtin': 'Built-in',
      'source.cordis': 'Cordis extension',
      'source.mnemon': 'Mnemon memory',
      'source.teams': 'Agent teams',
      'source.office': 'Office',
      'source.plugin': 'Plugin',
      'source.mcp': 'MCP · {server}',
    };

    /* Fixed type scale: 13 title / 12 body / 11.5 detail / 11 meta.
       Spacing on a 4/8px rhythm. All colors via host theme tokens. */
    const STYLE = `
/* Trigger — same geometry as the icon actions row buttons (mnemon-save form). */
.dsh-tt-wrap { display: inline-flex; position: relative; min-width: 0; }
.dsh-tt-button {
  corner-shape: round; cursor: pointer; width: 28px; height: 28px;
  color: var(--dsw-alias-label-tertiary); background: transparent; border: none;
  border-radius: 28px; justify-content: center; align-items: center; padding: 6px;
  transition: background-color .12s, color .12s; display: inline-flex;
}
.dsh-tt-button:hover, .dsh-tt-button[aria-expanded='true'] {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-secondary);
}
.dsh-tt-button:active { background: var(--dsw-alias-interactive-bg-active); }
.dsh-tt-button:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
.dsh-tt-icon { flex: none; width: 16px; height: 16px; display: inline-flex; }

/* Details panel (host stat-dialog skin). Positioned by JS relative to the
   trigger: above when it fits, else below, else the roomier side with an
   inner scroll. Explicit pixel insets cannot fall back to the viewport
   origin the way failed CSS anchor resolution does with tall content. */
.dsh-tt-panel {
  position: fixed; z-index: 1100; box-sizing: border-box;
  width: max-content;
  min-width: min(340px, calc(100vw - 24px));
  max-width: min(620px, calc(100vw - 24px));
  padding: 12px 16px 14px; border: 0; border-radius: var(--dsw-radius-lg);
  background: var(--dsw-specific-menu);
  backdrop-filter: var(--dsw-menu-backdrop-filter);
  --dsw-elevation-stroke-color: var(--dsw-alias-border-l1);
  box-shadow: var(--dsw-elevation-prominent);
  font-size: 12px; line-height: 18px;
  color: var(--dsw-alias-label-secondary); cursor: default;
  max-height: calc(100dvh - 24px); overflow-x: hidden; overflow-y: auto;
  margin: 0;
  visibility: hidden;
  animation: dsh-tt-in 120ms cubic-bezier(0, 0, 0.2, 1);
}
@keyframes dsh-tt-in {
  from { opacity: 0; translate: 0 2px; }
  to { opacity: 1; translate: 0 0; }
}

/* Panel heading: title left, tabular stat cluster right (failures and
   running carry state color; counts never rely on color alone). */
.dsh-tt-title {
  display: flex; justify-content: space-between; align-items: baseline;
  flex-wrap: wrap; gap: 2px 16px; margin: 2px 0 10px;
  color: var(--dsw-alias-label-primary); font-weight: 500; font-size: 13px; line-height: 18px;
}
.dsh-tt-titleLabel { display: inline-flex; align-items: center; gap: 6px; min-width: 0; white-space: nowrap; }
.dsh-tt-titleLabel svg { width: 14px; height: 14px; flex: none; }
.dsh-tt-titleStats {
  display: inline-flex; align-items: baseline; gap: 8px; flex-wrap: wrap;
  font-size: 11px; line-height: 16px; font-weight: 400;
  font-variant-numeric: tabular-nums; color: var(--dsw-alias-label-tertiary);
}
.dsh-tt-titleStats .dsh-tt-statErr { color: var(--dsw-alias-state-error-primary); }
.dsh-tt-titleStats .dsh-tt-statRun { color: var(--dsw-alias-state-warn-primary); }
.dsh-tt-rule { margin: 0 0 8px; border-top: 0.5px solid var(--dsw-alias-border-l2); }

/* Tool groups collapsed by default: name + source badge + aggregate meta
   is the scannable summary row; expanding reveals the call details. */
.dsh-tt-list { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.dsh-tt-grp { min-width: 0; }
.dsh-tt-grp + .dsh-tt-grp { margin-top: 2px; }
.dsh-tt-grpHead {
  display: grid; grid-template-columns: minmax(0, 1fr) auto auto;
  gap: 8px; align-items: center; min-width: 0; width: 100%;
  padding: 4px 6px; margin: 0 -6px; border: none; border-radius: var(--dsw-radius-sm);
  background: transparent; text-align: left; font: inherit; line-height: inherit;
  color: inherit; cursor: pointer;
}
@media (hover: hover) {
  .dsh-tt-grpHead:hover { background: var(--dsw-alias-interactive-bg-hover); }
}
.dsh-tt-grpHead:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: -1px;
}
.dsh-tt-nameCell { display: inline-flex; align-items: center; gap: 6px; min-width: 0; }
.dsh-tt-chev { flex: none; width: 12px; height: 12px; transition: transform 120ms ease; transform: rotate(-90deg); }
.dsh-tt-grpHead[aria-expanded='true'] .dsh-tt-chev { transform: rotate(0deg); }
.dsh-tt-name {
  min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11.5px; line-height: 16px; color: var(--dsw-alias-label-primary);
}
.dsh-tt-src {
  font-size: 10.5px; line-height: 16px; padding: 0 6px;
  border-radius: 999px; background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-tertiary); white-space: nowrap;
}
.dsh-tt-meta {
  font-variant-numeric: tabular-nums; font-size: 11px; line-height: 16px;
  color: var(--dsw-alias-label-tertiary); white-space: nowrap;
}
.dsh-tt-meta .dsh-tt-errText { color: var(--dsw-alias-state-error-primary); }

/* Expanded call details: strict three-column grid — status dot / summary /
   seq·duration — then facts, formatted argument JSON, and the result or
   failure block. Failures carry a drawn alert glyph so state never rests
   on color alone. */
.dsh-tt-calls { display: flex; flex-direction: column; gap: 6px; margin: 4px 0 8px; padding: 6px 0 2px 6px; min-width: 0; }
.dsh-tt-call { min-width: 0; }
.dsh-tt-callLine {
  display: grid; grid-template-columns: 10px minmax(0, 1fr) auto;
  gap: 8px; align-items: center; min-width: 0;
}
.dsh-tt-dot {
  justify-self: center; width: 6px; height: 6px; border-radius: 999px;
  background: var(--dsw-alias-state-success-primary);
}
.dsh-tt-dot[data-state='err'] { background: var(--dsw-alias-state-error-primary); }
.dsh-tt-dot[data-state='run'] { background: var(--dsw-alias-state-warn-primary); }
.dsh-tt-args {
  min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: var(--dsw-alias-label-secondary);
}
.dsh-tt-callMeta {
  font-variant-numeric: tabular-nums; font-size: 11px; line-height: 16px;
  color: var(--dsw-alias-label-tertiary); white-space: nowrap;
}
.dsh-tt-facts {
  margin: 1px 0 0 24px;
  font-size: 11px; line-height: 16px; font-variant-numeric: tabular-nums;
  color: var(--dsw-alias-label-tertiary);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.dsh-tt-argsBlock {
  margin: 3px 0 0 24px; padding: 6px 8px;
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-interactive-bg-hover);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 10.5px; line-height: 15px;
  color: var(--dsw-alias-label-secondary);
  max-height: 120px; overflow: auto;
  white-space: pre-wrap; overflow-wrap: anywhere;
  --dsh-scrollbar-thumb: var(--dsw-alias-scrollbar-bg-l2);
  --dsh-scrollbar-thumb-hover: var(--dsw-alias-scrollbar-hover-l2);
}
.dsh-tt-detail {
  margin: 3px 0 0 24px;
  font-size: 11.5px; line-height: 16px; color: var(--dsw-alias-label-tertiary);
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 6; overflow: hidden;
  overflow-wrap: anywhere;
}
.dsh-tt-detailFail {
  display: flex; gap: 5px; align-items: flex-start;
  -webkit-line-clamp: 4;
}
.dsh-tt-detailFail svg { flex: none; width: 12px; height: 12px; margin-top: 2px; }
.dsh-tt-errText { color: var(--dsw-alias-state-error-primary); }

@media (prefers-reduced-motion: reduce) {
  .dsh-tt-panel { animation: none; }
  .dsh-tt-chev { transition: none; }
}
`;

    const WRENCH_PATH = 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z';
    const ALERT_PATHS = ['M21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z', 'M12 9v4', 'M12 17h.01'];
    const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' };
    function WrenchIcon(size) {
      return h('svg', { viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': true, ...stroke }, h('path', { d: WRENCH_PATH }));
    }
    function AlertIcon() {
      return h('svg', { viewBox: '0 0 24 24', 'aria-hidden': true, className: 'dsh-tt-errText', ...stroke }, ALERT_PATHS.map((d) => h('path', { d, key: d })));
    }
    function Chevron() {
      return h('svg', { viewBox: '0 0 14 14', width: 12, height: 12, 'aria-hidden': true, className: 'dsh-tt-chev', ...stroke, strokeWidth: 1.5 }, h('path', { d: 'm3.5 5 3.5 3.5L10.5 5' }));
    }

    /** Classify a wire tool name into a display source. */
    function sourceLabel(name, t) {
      if (typeof name === 'string' && name.startsWith('mcp__')) {
        const rest = name.slice(5);
        const sep = rest.indexOf('__');
        return t('source.mcp', { server: sep > 0 ? rest.slice(0, sep) : rest });
      }
      if (/^cordis_(define|run|stop|undefine|inspect)/.test(name)) return t('source.cordis');
      if (name.startsWith('mnemon_')) return t('source.mnemon');
      if (name.startsWith('agent_teams_') || name.startsWith('team_task_')) return t('source.teams');
      if (name.startsWith('office_')) return t('source.office');
      return t('source.builtin');
    }

    function truncate(value, max) {
      const text = String(value);
      return text.length > max ? text.slice(0, max) + '…' : text;
    }

    function fmtDur(ms) {
      if (ms < 1000) return Math.max(1, Math.round(ms)) + 'ms';
      return (ms / 1000).toFixed(ms < 10000 ? 1 : 0) + 's';
    }

    function fmtClock(ms) {
      const d = new Date(ms);
      const p = (n) => String(n).padStart(2, '0');
      return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
    }

    /** One-line summary of the model's raw JSON arguments for one call. */
    const ARG_KEYS = ['command', 'file_path', 'path', 'query', 'pattern', 'url', 'skill', 'description', 'prompt', 'file', 'directory', 'id', 'name'];
    function argsSummary(call, t) {
      const raw = call.argsRaw;
      if (typeof raw !== 'string' || raw.trim() === '' || raw.trim() === '{}') return t('call.noArgs');
      let args;
      try { args = JSON.parse(raw); } catch { return truncate(raw.replace(/\s+/g, ' '), 90); }
      if (args === null || typeof args !== 'object' || Array.isArray(args)) {
        return truncate(JSON.stringify(args) ?? '', 90);
      }
      for (const key of ARG_KEYS) {
        const value = args[key];
        if (typeof value === 'string' && value.trim()) return truncate(value.trim().replace(/\s+/g, ' '), 90);
      }
      for (const value of Object.values(args)) {
        if (typeof value === 'string' && value.trim()) return truncate(value.trim().replace(/\s+/g, ' '), 90);
      }
      if (Array.isArray(args.todos)) return 'todos ×' + args.todos.length;
      try { return truncate(JSON.stringify(args).replace(/\s+/g, ' '), 90); } catch { return t('call.noArgs'); }
    }

    /** Formatted argument JSON for the expanded detail block. */
    function argsPretty(call) {
      const raw = call.argsRaw;
      if (typeof raw !== 'string' || raw.trim() === '' || raw.trim() === '{}') return undefined;
      try {
        return truncate(JSON.stringify(JSON.parse(raw), null, 2), 2000);
      } catch {
        return truncate(raw, 2000);
      }
    }

    /** Longer model-facing text preview of a settled result (expanded).
        `images` is the count already computed by the caller. */
    function resultPreview(data, t, images) {
      const blocks = data.message?.content;
      if (!Array.isArray(blocks)) return undefined;
      let other = false;
      let text;
      for (const block of blocks) {
        if (block && typeof block === 'object') {
          if (text === undefined && typeof block.text === 'string' && block.text.trim().length > 0) {
            text = truncate(block.text.trim().replace(/\s+/g, ' '), 600);
          } else if (block.type !== 'image' && block.type !== 'tool_use') {
            other = true;
          }
        }
      }
      if (text !== undefined) return text;
      if (images > 0) return t('result.image', { count: String(images) });
      if (other) return t('result.nonText');
      return undefined;
    }

    /**
     * Aggregate root calls per tool, preserving first-seen order, keeping
     * each group's calls in dispatch (seq) order with their settled state.
     */
    function aggregate(calls, settled) {
      const byId = new Map(settled.map((s) => [s.callId, s]));
      const groups = [];
      const byName = new Map();
      for (const call of calls) {
        let group = byName.get(call.name);
        if (group === undefined) {
          group = { name: call.name, count: 0, errors: 0, running: 0, durationMs: 0, hasDuration: false, hasRunning: false, calls: [] };
          byName.set(call.name, group);
          groups.push(group);
        }
        group.count += 1;
        group.calls.push(call);
        const state = byId.get(call.callId);
        if (state === undefined) {
          group.running += 1;
          group.hasRunning = true;
          continue;
        }
        if (state.isError) group.errors += 1;
        const delta = state.time - call.time;
        if (Number.isFinite(delta) && delta >= 0) {
          group.durationMs += delta;
          group.hasDuration = true;
        }
      }
      return groups;
    }

    function durationPart(group, t) {
      if (group.hasDuration) return (group.hasRunning ? '\u2265' : '') + fmtDur(group.durationMs);
      if (group.hasRunning) return t('meta.running');
      return '';
    }

    function CallRow({ call, state, t }) {
      const stateKey = state === undefined ? 'running' : state.isError ? 'failed' : 'ok';
      const duration = state !== undefined && state.time >= call.time ? fmtDur(state.time - call.time) : t('call.running');
      const failText = state !== undefined && state.isError
        ? (state.reason || [state.name, state.code].filter(Boolean).join(' ') || undefined)
        : undefined;
      const identity = state !== undefined && state.isError && state.name !== undefined
        ? [state.name, state.code].filter(Boolean).join(' · ')
        : undefined;
      const pretty = argsPretty(call);
      const facts = [];
      if (typeof call.step === 'number') facts.push(t('facts.step', { step: String(call.step) }));
      facts.push(fmtClock(call.time));
      if (state !== undefined && state.subCalls > 0) facts.push(t('facts.subcalls', { count: String(state.subCalls) }));
      if (state !== undefined && state.images > 0) facts.push(t('facts.images', { count: String(state.images) }));
      return h('div', { className: 'dsh-tt-call' },
        h('div', { className: 'dsh-tt-callLine' },
          h('span', {
            className: 'dsh-tt-dot', 'data-state': stateKey, role: 'img',
            'aria-label': t('state.' + stateKey), title: t('state.' + stateKey),
          }),
          h('span', { className: 'dsh-tt-args', title: typeof call.argsRaw === 'string' && call.argsRaw.length > 0 ? call.argsRaw : undefined },
            argsSummary(call, t)),
          h('span', { className: 'dsh-tt-callMeta' }, '#' + call.seq + ' · ' + duration),
        ),
        h('div', { className: 'dsh-tt-facts' }, facts.join(' · ')),
        pretty !== undefined && h('div', { className: 'dsh-tt-argsBlock' }, pretty),
        failText !== undefined && h('div', { className: 'dsh-tt-detail dsh-tt-detailFail' },
          AlertIcon(),
          h('span', { className: 'dsh-tt-errText' },
            identity !== undefined && identity !== failText ? identity + ' — ' + failText : failText)),
        state !== undefined && !state.isError && state.preview !== undefined
          && h('div', { className: 'dsh-tt-detail' }, state.preview),
      );
    }

    function GroupRow({ group, t }) {
      const [collapsed, setCollapsed] = useState(true);
      const duration = durationPart(group, t);
      return h('div', { className: 'dsh-tt-grp' },
        h('button', {
          type: 'button',
          className: 'dsh-tt-grpHead',
          'aria-expanded': !collapsed,
          onClick: () => { setCollapsed(!collapsed); },
        },
          h('span', { className: 'dsh-tt-nameCell' },
            Chevron(),
            h('span', { className: 'dsh-tt-name', title: group.name }, group.name),
          ),
          h('span', { className: 'dsh-tt-src' }, sourceLabel(group.name, t)),
          h('span', { className: 'dsh-tt-meta' },
            '\u00d7' + group.count,
            duration ? ' · ' + duration : null,
            group.errors > 0 ? h('span', { className: 'dsh-tt-errText' }, ' · ' + t('meta.error', { count: String(group.errors) })) : null,
          ),
        ),
        !collapsed && h('div', { className: 'dsh-tt-calls' },
          group.calls.map((call) => h(CallRow, { key: call.callId, call, state: group.settledById.get(call.callId), t })),
        ),
      );
    }

    function TurnToolsPanel({ view, t }) {
      const [open, setOpen] = useState(false);
      const rootRef = useRef(null);
      const panelRef = useRef(null);

      useEffect(() => {
        if (!open) return undefined;
        const onKeyDown = (e) => { if (e.key === 'Escape') setOpen(false); };
        const onClick = (e) => {
          if (e.target instanceof Node
            && rootRef.current?.contains(e.target) !== true
            && panelRef.current?.contains(e.target) !== true) {
            setOpen(false);
          }
        };
        document.addEventListener('keydown', onKeyDown);
        document.addEventListener('click', onClick, true);
        return () => {
          document.removeEventListener('keydown', onKeyDown);
          document.removeEventListener('click', onClick, true);
        };
      }, [open]);

      /* Pixel-anchored placement: above the trigger when it fits, else
         below, else the roomier side with an inner scroll. Recomputed
         whenever the panel's content resizes (group expand/collapse). */
      useLayoutEffect(() => {
        if (!open) return undefined;
        const position = () => {
          const trigger = rootRef.current;
          const panel = panelRef.current;
          if (trigger === null || panel === null) return;
          const rect = trigger.getBoundingClientRect();
          const margin = 12;
          const gap = 8;
          const viewportH = window.innerHeight;
          const viewportW = window.innerWidth;
          panel.style.maxHeight = '';
          const height = panel.offsetHeight;
          const width = panel.offsetWidth;
          const spaceAbove = rect.top - gap - margin;
          const spaceBelow = viewportH - rect.bottom - gap - margin;
          let top;
          if (height <= spaceAbove) {
            top = rect.top - gap - height;
          } else if (height <= spaceBelow) {
            top = rect.bottom + gap;
          } else if (spaceAbove >= spaceBelow) {
            const cap = Math.max(160, spaceAbove);
            panel.style.maxHeight = cap + 'px';
            top = rect.top - gap - Math.min(height, cap);
          } else {
            const cap = Math.max(160, spaceBelow);
            panel.style.maxHeight = cap + 'px';
            top = rect.bottom + gap;
          }
          let left = rect.left;
          if (left + width > viewportW - margin) left = viewportW - margin - width;
          if (left < margin) left = margin;
          panel.style.top = Math.round(top) + 'px';
          panel.style.left = Math.round(left) + 'px';
          panel.style.visibility = 'visible';
        };
        position();
        const observer = new ResizeObserver(position);
        if (panelRef.current !== null) observer.observe(panelRef.current);
        window.addEventListener('resize', position);
        return () => {
          observer.disconnect();
          window.removeEventListener('resize', position);
          if (panelRef.current !== null) panelRef.current.style.visibility = '';
        };
      }, [open]);

      const settledById = new Map(view.settled.map((s) => [s.callId, s]));
      const groups = aggregate(view.calls, view.settled);
      for (const group of groups) group.settledById = settledById;
      const failed = groups.reduce((n, g) => n + g.errors, 0);
      const running = groups.reduce((n, g) => n + g.running, 0);

      const triggerButton = h('button', {
        type: 'button',
        className: 'dsh-tt-button',
        'aria-label': t('action.aria'),
        'aria-haspopup': 'dialog',
        'aria-expanded': open,
        onClick: () => { setOpen(!open); },
      }, h('span', { className: 'dsh-tt-icon' }, WrenchIcon(16)));

      return h('span', { ref: rootRef, className: 'dsh-tt-wrap' },
        Tooltip !== null
          ? h(Tooltip, { label: t('action.aria'), side: 'bottom', disabled: open }, triggerButton)
          : h('span', { title: t('action.aria') }, triggerButton),
        open && createPortal(
          h('div', {
            ref: panelRef,
            className: 'dsh-tt-panel',
            role: 'dialog',
            'aria-label': t('panel.title'),
          },
            h('div', { className: 'dsh-tt-title' },
              h('span', { className: 'dsh-tt-titleLabel' }, WrenchIcon(14), t('panel.title')),
              h('span', { className: 'dsh-tt-titleStats' },
                h('span', { key: 'total' }, t('panel.total', { calls: String(view.calls.length), tools: String(groups.length) })),
                failed > 0 ? h('span', { key: 'failed', className: 'dsh-tt-statErr' }, t('panel.failed', { count: String(failed) })) : null,
                running > 0 ? h('span', { key: 'running', className: 'dsh-tt-statRun' }, t('panel.running', { count: String(running) })) : null,
              ),
            ),
            h('div', { className: 'dsh-tt-rule', 'aria-hidden': true }),
            h('div', { className: 'dsh-tt-list' },
              groups.map((group) => h(GroupRow, { key: group.name, group, t })),
            ),
          ),
          document.body,
        ),
      );
    }

    /**
     * Assistant-message action: sits in the completed-turn icon actions row,
     * level with the turn-usage pill (same seat as mnemon's save button).
     * Resolves the owning turn from the closing message id, then reads the
     * turn's published tool data.
     */
    function TurnToolsAction(props) {
      const { messageId, useChat } = props;
      const t = props.t ?? ((key) => key);
      if (typeof messageId !== 'string' || messageId === '' || typeof useChat !== 'function') return null;
      const view = useChat((snapshot) => {
        const timeline = snapshot?.timeline;
        if (timeline === undefined || timeline.turns === undefined) return undefined;
        for (const turnNo of timeline.turnOrder) {
          const location = timeline.turns.get(turnNo);
          const data = location?.data !== undefined ? location.data.get(KIND) : undefined;
          if (data !== undefined && data.closings !== undefined && data.closings.includes(messageId)) return data;
        }
        return undefined;
      });
      if (view === undefined || view.calls.length === 0) return null;
      return h(TurnToolsPanel, { view, t });
    }

    /**
     * Per-turn tool-call accumulator over session events. `tool/call` events
     * are root calls; results counted only on the append surface so compaction
     * replays do not double-count. Assistant message ids are recorded per turn
     * so the assistant-actions entry can map its messageId back to the turn.
     * Members mirror the shipped deliverables Definition (start keyed by turn,
     * immutable array updates).
     */
    const definition = {
      kind: KIND,
      match(event) {
        const data = event.data;
        if (event.type === 'turn/start') {
          return typeof data?.turn === 'number' ? { id: String(data.turn), role: 'start' } : null;
        }
        if (event.type === 'tool/call') {
          return typeof data?.turn === 'number' && typeof data?.name === 'string'
            ? { id: String(data.turn), role: 'update' }
            : null;
        }
        if (event.type === 'tool/result') {
          return typeof data?.turn === 'number' && event.surfaceOp === 'append'
            ? { id: String(data.turn), role: 'update' }
            : null;
        }
        if (event.type === 'assistant/message') {
          return typeof data?.turn === 'number' ? { id: String(data.turn), role: 'update' } : null;
        }
        return null;
      },
      start(_context, match) {
        return {
          turn: match.event.data.turn,
          calls: [],
          byId: new Map(),
          settled: new Map(),
          closingIds: [],
          pub: undefined,
          pubCalls: undefined,
          pubSettled: undefined,
          pubClosings: undefined,
        };
      },
      update(context, match) {
        const state = context.state;
        const event = match.event;
        if (event.type === 'assistant/message') {
          const id = event.data.message?.id;
          if (typeof id !== 'string' || id === '' || state.closingIds.includes(id)) return state;
          return { ...state, closingIds: state.closingIds.concat([id]) };
        }
        if (event.type === 'tool/call') {
          const callId = String(event.data.callId);
          if (state.byId.has(callId)) return state;
          const entry = {
            callId,
            name: event.data.name,
            seq: event.seq,
            time: event.time,
            step: typeof event.data.step === 'number' ? event.data.step : undefined,
            argsRaw: typeof event.data.arguments === 'string' ? event.data.arguments : '',
          };
          const calls = state.calls.concat([entry]);
          const byId = new Map(state.byId);
          byId.set(callId, entry);
          return { ...state, calls, byId };
        }
        const result = event.data;
        const callId = String(result.message?.source?.callId);
        if (!state.byId.has(callId) || state.settled.has(callId)) return state;
        const isError = result.message.isError === true;
        const error = result.error;
        let images = 0;
        let subCalls = 0;
        const blocks = result.message?.content;
        if (Array.isArray(blocks)) {
          for (const block of blocks) {
            if (block && typeof block === 'object') {
              if (block.type === 'image') images += 1;
              else if (block.type === 'tool_use') subCalls += 1;
            }
          }
        }
        const settledMap = new Map(state.settled);
        settledMap.set(callId, {
          callId,
          isError,
          time: event.time,
          reason: error?.reason !== undefined ? truncate(String(error.reason), 400) : undefined,
          name: error?.name,
          code: error?.code,
          subCalls,
          images,
          preview: isError ? undefined : resultPreview(result, (key) => zh[key] ?? en[key] ?? key, images),
        });
        return { ...state, settled: settledMap };
      },
      buildLocationData(context, scope, previous) {
        if (scope !== 'turn' || context.state === undefined) return null;
        const state = context.state;
        if (state.pub === undefined || state.pubCalls !== state.calls
          || state.pubSettled !== state.settled || state.pubClosings !== state.closingIds) {
          state.pub = Object.freeze({
            calls: state.calls,
            settled: Array.from(state.settled.values()),
            closings: state.closingIds,
          });
          state.pubCalls = state.calls;
          state.pubSettled = state.settled;
          state.pubClosings = state.closingIds;
        }
        const value = state.pub;
        if (previous !== null && previous.kind === 'turn' && previous.turn === state.turn
          && previous.key === KIND && previous.value === value) {
          return previous;
        }
        return { kind: 'turn', turn: state.turn, key: KIND, value };
      },
    };

    return {
      inject: ['slots', 'locale', 'uiConversation'],
      apply(ctx) {
        const style = document.createElement('style');
        style.setAttribute('data-dsh-turn-tools', '');
        style.textContent = STYLE;
        document.head.appendChild(style);
        ctx.effect(() => () => { style.remove(); }, 'turn-tools: styles');
        ctx.uiConversation.events.register(definition);
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'turn-tools: dictionaries');
        ctx.slots.inject('conversation.chat.assistant-actions', () => ctx.slots.register({
          name: 'conversation.chat.assistant-actions',
          id: 'dsh-turn-tools',
          order: 85,
          locale: NS,
        }, TurnToolsAction));
      },
    };
  },
});
