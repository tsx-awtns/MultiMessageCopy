// Nexus Realm
// File: ui/imageStyle.ts
// Purpose: Reads the active Discord theme as plain colors for saved images.

import type { ImageStyle } from "../export/formats/html";
import { getThemeGradient } from "../platform";

type Rgb = [number, number, number];

const CHAT_SURFACES = ["--background-base-lower", "--background-primary"];

const css = (color: Rgb) => `rgb(${color.join(" ")})`;

function luminance(color: Rgb): number {
    const [r, g, b] = color.map(value => value / 255).map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: Rgb, b: Rgb): number {
    const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
    return (high + 0.05) / (low + 0.05);
}

function createReader() {
    const probe = document.createElement("span");
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    document.body.append(probe);
    return {
        resolve(value: string): string {
            probe.style.color = "transparent";
            probe.style.color = value;
            return getComputedStyle(probe).color;
        },
        flatten(...layers: string[]): Rgb {
            for (const layer of layers) {
                context.fillStyle = layer;
                context.fillRect(0, 0, 1, 1);
            }
            const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
            return [r, g, b];
        },
        close: () => probe.remove()
    };
}

export function readImageStyle(choice: string): ImageStyle {
    if (choice === "light" || choice === "dark") return { variables: {}, background: "var(--bg)", scheme: choice };
    const reader = createReader();
    try {
        const isLight = document.querySelector(".theme-light") !== null && document.querySelector(".theme-dark") === null;
        const gradient = getThemeGradient();
        const usesGradient = Boolean(gradient && !/[;{}<]/.test(gradient) && CSS.supports("background-image", gradient));
        const stops = usesGradient ? gradient!.match(/#[0-9a-f]{3,8}\b|(?:rgb|hsl|oklab|oklch|color)a?\([^()]*\)/gi) ?? [] : [];
        const base = reader.resolve("var(--mmc-base)");
        const surface = reader.resolve(`var(${CHAT_SURFACES[0]}, var(${CHAT_SURFACES[1]}, transparent))`);
        const fallback = isLight ? "#fff" : "#1a1a1e";
        const grounds = (stops.length ? stops : [base]).map(color => reader.flatten(fallback, color, surface));
        const [background] = grounds;
        const readable = (value: string, minimum: number): string => {
            const color = reader.flatten(css(background), reader.resolve(value));
            if (grounds.every(ground => contrast(color, ground) >= minimum)) return css(color);
            const worst = (candidate: Rgb) => Math.min(...grounds.map(ground => contrast(candidate, ground)));
            return worst([255, 255, 255]) >= worst([0, 0, 0]) ? "#fff" : "#000";
        };
        const text = readable("var(--mmc-text)", 4.5);
        const accent = css(reader.flatten(reader.resolve("var(--mmc-accent)")));
        const mix = (amount: number, color = text) => `color-mix(in srgb, ${color} ${amount}%, transparent)`;
        return {
            variables: {
                "--bg": css(background),
                "--panel": mix(6),
                "--soft": mix(10),
                "--line": mix(22),
                "--text": text,
                "--title": readable("var(--mmc-title)", 4.5),
                "--muted": readable("var(--mmc-muted)", 4.5) === text ? mix(80) : readable("var(--mmc-muted)", 4.5),
                "--link": readable(`color-mix(in oklab, ${accent} 60%, ${text})`, 4.5),
                "--accent": accent,
                "--mark": mix(32, accent)
            },
            background: usesGradient ? `linear-gradient(${surface}, ${surface}), ${gradient} ${fallback}` : css(background),
            scheme: isLight ? "light" : "dark"
        };
    } finally {
        reader.close();
    }
}
