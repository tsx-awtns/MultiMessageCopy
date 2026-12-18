// Nexus Realm
// File: ui/themeAccent.ts
// Purpose: Derives a readable accent color from whatever Discord theme is active.

export interface Accent {
    base: string;
    hover: string;
    text: string;
}

interface Color {
    rgb: [number, number, number];
    lightness: number;
    chroma: number;
    hue: number;
}

const BLURPLE_HUE = 277;
const COLOR_PATTERN = /#[0-9a-f]{3,8}\b|(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/gi;
const PRIMARY_TOKENS = ["--control-primary-background-default", "--brand-500"];
const SURFACE_TOKENS = ["--background-surface-high", "--background-base-lower", "--background-base-low", "--background-base-lowest", "--background-primary", "--background-secondary", "--background-tertiary"];

const canvas = document.createElement("canvas");
canvas.width = canvas.height = 1;
const context = canvas.getContext("2d", { willReadFrequently: true });

const toLinear = (value: number) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;

function parse(css: string): Color | null {
    if (!context || !css || !CSS.supports("color", css)) return null;
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = css;
    context.fillRect(0, 0, 1, 1);
    const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;
    if (alpha < 32) return null;
    const [r, g, b] = [red, green, blue].map(value => toLinear(value / 255));
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
    const yellow = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
    return {
        rgb: [r, g, b],
        lightness: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
        chroma: Math.hypot(a, yellow),
        hue: (Math.atan2(yellow, a) * 180 / Math.PI + 360) % 360
    };
}

const luminance = ({ rgb: [r, g, b] }: Color) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const colorsIn = (css: string) => (css.match(COLOR_PATTERN) ?? []).map(parse).filter(color => color !== null);
const mostColorful = (colors: Color[]) => colors.reduce<Color | null>((best, color) => !best || color.chroma > best.chroma ? color : best, null);

function readTokens(names: string[]): Color[] {
    const probe = document.createElement("span");
    document.body.append(probe);
    const colors = names.map(name => {
        probe.style.color = `var(${name}, transparent)`;
        return parse(getComputedStyle(probe).color);
    });
    probe.remove();
    return colors.filter(color => color !== null);
}

function readThemeColors(): Color[] {
    const root = document.documentElement;
    const styles = getComputedStyle(root);
    const colors = [...root.style].filter(name => /^--.*(theme|gradient)/.test(name)).flatMap(name => colorsIn(styles.getPropertyValue(name)));
    const layers: Element[] = [...document.querySelectorAll('[class^="bg_"]')];
    for (let element = document.querySelector("main"); element; element = element.parentElement) layers.push(element);
    for (const layer of layers) {
        const image = getComputedStyle(layer).backgroundImage;
        if (image.includes("gradient(")) colors.push(...colorsIn(image));
    }
    return colors;
}

function build(lightness: number, chroma: number, hue: number): Accent | null {
    const base = `oklch(${lightness.toFixed(3)} ${chroma.toFixed(3)} ${hue.toFixed(1)})`;
    const color = parse(base);
    if (!color) return null;
    const light = 1.05 / (luminance(color) + 0.05) >= 4.2;
    return { base, hover: `color-mix(in oklab, ${base} 86%, ${light ? "black" : "white"})`, text: light ? "#fff" : "#111214" };
}

export function readThemeAccent(gradient: string | null): Accent | null {
    const override = readTokens(PRIMARY_TOKENS).find(color => color.chroma > 0.04 && Math.abs(color.hue - BLURPLE_HUE) > 12);
    const [surface, ...others] = readTokens(SURFACE_TOKENS);
    const onDark = !surface || surface.lightness < 0.6;
    const [min, max] = onDark ? [0.55, 0.78] : [0.42, 0.6];
    const chosen = colorsIn(gradient ?? "");
    const strong = override ?? [mostColorful(chosen), mostColorful(readThemeColors())].find(color => color && color.chroma > 0.04);
    if (strong) return build(clamp(strong.lightness, min, max), clamp(strong.chroma, 0.09, 0.22), strong.hue);
    const tint = mostColorful(surface ? [surface, ...others] : others);
    if (tint && tint.chroma > 0.016) return build(onDark ? 0.57 : 0.5, 0.16, tint.hue);
    return chosen.length ? build(onDark ? 0.9 : 0.25, 0, 0) : null;
}
