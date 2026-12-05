/** Verifies Material 3 CSS token definitions cover all theme and component references. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {describe, test} = require('node:test');

const root = path.join(__dirname, '..');
const themeFiles = [
    'light.css',
    'light-mc.css',
    'light-hc.css',
    'dark.css',
    'dark-mc.css',
    'dark-hc.css',
];

function collectDeclaredProperties(cssText) {
    return new Set(
        [...cssText.matchAll(/(--[a-z0-9-]+)\s*:/gi)].map((match) => match[1]),
    );
}

function collectReferencedProperties(cssText) {
    return new Set(
        [...cssText.matchAll(/var\(\s*(--[a-z0-9-]+)\b/gi)].map((match) => match[1]),
    );
}

describe('Material 3 token stylesheet consistency', () => {
    test('should resolve every referenced token custom property in every color theme when styles load', () => {
        const appCss = fs.readFileSync(path.join(root, 'M3', 'css', 'app.css'), 'utf8');
        const baselineCss = fs.readFileSync(
            path.join(root, 'M3', 'tokens', 'css', 'baseline.css'),
            'utf8',
        );
        const tokenFiles = [
            ...baselineCss.matchAll(/@import\s+url\(\s*([^)]+)\s*\)/gi),
        ].map((match) => match[1].trim().replace(/^["']|["']$/g, ''));

        assert.match(appCss, /@import\s+url\(\s*["']?\.\.\/tokens\/css\/baseline\.css["']?\s*\)/);

        const globalDefined = collectDeclaredProperties(appCss);
        const referenced = collectReferencedProperties(appCss);

        for (const fileName of tokenFiles) {
            const css = fs.readFileSync(
                path.join(root, 'M3', 'tokens', 'css', fileName),
                'utf8',
            );
            for (const prop of collectDeclaredProperties(css)) {
                globalDefined.add(prop);
            }
            for (const prop of collectReferencedProperties(css)) {
                referenced.add(prop);
            }
        }

        const popupHtml = fs.readFileSync(path.join(root, 'popup.html'), 'utf8');
        for (const styleMatch of popupHtml.matchAll(/<style>([\s\S]*?)<\/style>/gi)) {
            for (const prop of collectReferencedProperties(styleMatch[1])) {
                referenced.add(prop);
            }
        }

        for (const themeFile of themeFiles) {
            const themeCss = fs.readFileSync(
                path.join(root, 'M3', 'css', themeFile),
                'utf8',
            );
            const themeDefined = collectDeclaredProperties(themeCss);
            const missing = [...referenced].filter(
                (prop) => !globalDefined.has(prop) && !themeDefined.has(prop),
            );
            assert.deepEqual(
                missing,
                [],
                `${themeFile} must define every theme token referenced by M3 stylesheets and popup.html`,
            );
        }
    });

    test('should keep token-preferred inverse and surface-tint names across every color theme', () => {
        for (const themeFile of themeFiles) {
            const themeCss = fs.readFileSync(
                path.join(root, 'M3', 'css', themeFile),
                'utf8',
            );
            const themeDefined = collectDeclaredProperties(themeCss);
            assert.ok(themeDefined.has('--md-sys-color-on-inverse-surface'), themeFile);
            assert.ok(themeDefined.has('--md-sys-color-on-inverse-primary'), themeFile);
            assert.ok(themeDefined.has('--md-sys-color-on-surface-tint'), themeFile);
            assert.equal(themeDefined.has('--md-sys-color-inverse-on-surface'), false, themeFile);
            assert.equal(themeDefined.has('--md-sys-color-surface-tint'), false, themeFile);
        }
    });

    test('should avoid arbitrary visual values in active screen styles', () => {
        const htmlFiles = ['popup.html', 'options.html', 'footer.html'];
        const literalVisualValue = /(?:#[0-9a-f]{3,8}|\brgb\(|(?:^|[^\w-])\d+(?:\.\d+)?(?:px|ms))/i;

        for (const fileName of htmlFiles) {
            const html = fs.readFileSync(path.join(root, fileName), 'utf8');
            for (const styleMatch of html.matchAll(/<style>([\s\S]*?)<\/style>/gi)) {
                const violations = [...styleMatch[1].matchAll(/^[ \t]*[a-z-]+:\s*([^;]+);/gim)]
                    .map((match) => match[1].trim())
                    .filter((value) => literalVisualValue.test(value));
                assert.deepEqual(violations, [], `${fileName} must not use arbitrary visual values`);
            }
        }
    });

    test('should define spacing and component tokens used by popup and options screens', () => {
        const spacingCss = fs.readFileSync(
            path.join(root, 'M3', 'tokens', 'css', 'spacing.css'),
            'utf8',
        );
        const componentsCss = fs.readFileSync(
            path.join(root, 'M3', 'tokens', 'css', 'components.css'),
            'utf8',
        );

        for (const token of [
            '--md-sys-spacing-1',
            '--md-sys-spacing-2',
            '--md-sys-spacing-4',
            '--md-sys-spacing-6',
        ]) {
            assert.ok(spacingCss.includes(token), `spacing token ${token}`);
        }

        for (const token of [
            '--md-comp-card-shadow',
            '--md-comp-button-medium-height',
            '--md-comp-button-full-radius',
            '--md-comp-status-success',
            '--md-comp-status-warning',
            '--md-comp-status-error',
        ]) {
            assert.ok(componentsCss.includes(token), `component token ${token}`);
        }
    });
});