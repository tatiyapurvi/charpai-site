// Small helpers the variations share

export const DEG = Math.PI / 180;

// n wrapped into 0…m, for a negative n too
export const mod = (n, m) => ((n % m) + m) % m;

export const fract = (x) => x - Math.floor(x);

// 0 up to a, 1 from b on, eased in and out between them
export const smooth = (a, b, x) => {
	const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
	return t * t * (3 - 2 * t);
};

// A number 0…1 that stays the same for n (and a seed)
export const hash = (n, seed) => fract(Math.sin(n * 91.3458 + seed * 47.853) * 43758.5453);

// A random number generator (0…1) that gives the same numbers every time for a seed
export const seeded = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

// A list shuffled in place, with such a generator
export const shuffle = (list, random) => {
	for (let i = list.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[list[i], list[j]] = [list[j], list[i]];
	}
	return list;
};

// 0…count − 1 in a shuffled order, the same every time for a seed
export const shuffled = (count, seed) =>
	shuffle(
		Array.from({ length: count }, (_, i) => i),
		seeded(seed),
	);

export const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
