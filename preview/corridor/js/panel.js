// The settings panel: a control for each of a variation's settings, grouped as the variation lists them
// (js/index.js, js/index8.js). A change goes to onChange(key, value), which updates the settings and eases
// the corridor towards them.
//
// The settings changed from their defaults are also kept in the page's link, as #key=value&key=value, so a
// look can be shared or come back to: the panel reads them when the page opens, and writes them as they
// change.

// The ratio's choices, [label, width / height]
export const RATIOS = [
	['1:1', 1],
	['4:5', 4 / 5],
	['3:4', 3 / 4],
	['2:3', 2 / 3],
	['9:16', 9 / 16],
	['4:3', 4 / 3],
	['3:2', 3 / 2],
	['16:9', 16 / 9],
];

const el = (tag, className, text) => {
	const node = document.createElement(tag);
	if (className) node.className = className;
	if (text) node.textContent = text;
	return node;
};

const decimals = (step) => (step < 0.1 ? 2 : step < 1 ? 1 : 0);

// SETTINGS: the variation's settings; GROUPS: [title, rows], each row [label, key, min, max, step,
// unit], [label, key, choices] for a list of choices like RATIOS, or [label, key, 'checkbox'].
// Returns show(): every control shows SETTINGS again, after a setting changed from outside the panel.
export function createPanel(SETTINGS, GROUPS, onChange) {
	// what "reset" goes back to
	const DEFAULTS = { ...SETTINGS };
	const panel = el('aside', 'panel');
	panel.setAttribute('aria-label', 'Settings');

	const toggle = el('button', 'panel__toggle', 'Settings');
	toggle.type = 'button';
	const body = el('div', 'panel__body');
	body.id = 'panel-body';
	toggle.setAttribute('aria-controls', body.id);
	const setOpen = (open) => {
		toggle.setAttribute('aria-expanded', open);
		body.hidden = !open;
	};
	toggle.addEventListener('click', () => setOpen(body.hidden));
	setOpen(false);

	// Each control: its setting's key; show(), for a value set from outside it (reset, the link, or the page
	// around the panel); allowed(value), the nearest value it can have
	const controls = [];

	// The link: the settings that differ from their defaults, written a moment after the last change
	const writeLink = () => {
		const changed = controls.filter(({ key }) => SETTINGS[key] !== DEFAULTS[key]).map(({ key }) => `${key}=${Number(SETTINGS[key].toFixed(4))}`);
		history.replaceState(null, '', changed.length ? `#${changed.join('&')}` : window.location.pathname + window.location.search);
	};
	let writing = null;
	const linkSoon = () => {
		clearTimeout(writing);
		writing = setTimeout(writeLink, 300);
	};
	// …and read: every setting as the link has it, or at its default
	const readLink = () => {
		const link = new URLSearchParams(window.location.hash.slice(1));
		for (const { key, allowed } of controls) {
			const given = link.has(key) ? Number(link.get(key)) : NaN;
			const value = Number.isFinite(given) ? allowed(given) : DEFAULTS[key];
			if (value !== SETTINGS[key]) onChange(key, value);
		}
	};

	const showAll = () => {
		for (const control of controls) control.show();
		linkSoon();
	};
	// a change made in the panel
	const set = (key, value) => {
		onChange(key, value);
		linkSoon();
	};

	for (const [title, rows] of GROUPS) {
		const group = el('fieldset', 'panel__group');
		group.append(el('legend', 'panel__title', title));

		for (const [label, key, min, max, step, unit = ''] of rows) {
			if (min === 'checkbox') {
				// On or off, as 1 or 0, so the value can still be eased
				const row = el('label', 'panel__row panel__row--check');
				const input = el('input', 'panel__check');
				input.type = 'checkbox';
				const show = () => (input.checked = SETTINGS[key] >= 0.5);
				input.addEventListener('change', () => {
					set(key, input.checked ? 1 : 0);
					show();
				});
				row.append(el('span', 'panel__label', label), input);
				group.append(row);
				show();
				controls.push({ key, show, allowed: (value) => (value >= 0.5 ? 1 : 0) });
				continue;
			}

			if (Array.isArray(min)) {
				const row = el('div', 'panel__row panel__row--choices');
				const choices = el('div', 'panel__choices');
				choices.setAttribute('role', 'group');
				choices.setAttribute('aria-label', label);
				const buttons = min.map(([name, value]) => {
					const button = el('button', 'panel__choice', name);
					button.type = 'button';
					button.addEventListener('click', () => {
						set(key, value);
						show();
					});
					return [button, value];
				});
				const show = () => {
					for (const [button, value] of buttons) {
						button.setAttribute('aria-pressed', Math.abs(value - SETTINGS[key]) < 1e-6);
					}
				};
				choices.append(...buttons.map(([button]) => button));
				row.append(el('span', 'panel__label', label), choices);
				group.append(row);
				show();
				// the choice nearest to it
				const allowed = (value) => min.map(([, choice]) => choice).reduce((best, choice) => (Math.abs(choice - value) < Math.abs(best - value) ? choice : best));
				controls.push({ key, show, allowed });
				continue;
			}

			const row = el('label', 'panel__row');
			const input = el('input', 'panel__range');
			Object.assign(input, { type: 'range', min, max, step, value: SETTINGS[key] });
			const output = el('output', 'panel__value');
			const show = () => {
				input.value = SETTINGS[key];
				output.textContent = `${Number(SETTINGS[key]).toFixed(decimals(step))}${unit}`;
			};
			input.addEventListener('input', () => {
				set(key, Number(input.value));
				show();
			});
			row.append(el('span', 'panel__label', label), input, output);
			group.append(row);
			show();
			controls.push({ key, show, allowed: (value) => Math.min(max, Math.max(min, value)) });
		}
		body.append(group);
	}

	// A button that copies what text() gives, and says so for a moment
	const copier = (name, text) => {
		const button = el('button', 'panel__button', name);
		button.type = 'button';
		button.addEventListener('click', async () => {
			try {
				await navigator.clipboard.writeText(text());
				button.textContent = 'copied';
			} catch {
				// no clipboard here (a page that isn't secure, or permission refused)
				button.textContent = "couldn't copy";
			}
			setTimeout(() => (button.textContent = name), 1500);
		});
		return button;
	};
	const reset = el('button', 'panel__button', 'reset');
	reset.type = 'button';
	reset.addEventListener('click', () => {
		for (const [key, value] of Object.entries(DEFAULTS)) onChange(key, value);
		showAll();
	});
	const actions = el('div', 'panel__actions');
	actions.append(
		copier('copy values', () => JSON.stringify(SETTINGS, null, 2)),
		copier('copy link', () => {
			clearTimeout(writing);
			writeLink();
			return window.location.href;
		}),
		reset,
	);
	body.append(actions);

	panel.append(toggle, body);
	document.body.append(panel);

	// The link's settings as the page opens, and when the link changes under it (one pasted over it, say);
	// the link then says what was taken from it (a value past a control's end, at that end)
	const fromLink = () => {
		readLink();
		showAll();
	};
	fromLink();
	window.addEventListener('hashchange', fromLink);

	return showAll;
}
