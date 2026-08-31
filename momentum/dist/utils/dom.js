/**
 * Tiny typed DOM builder.
 *
 * Everything in the UI is built with real elements and real event listeners —
 * there is no `innerHTML` anywhere in the app, so untrusted text (habit names,
 * journal entries, imported backups) can never become markup.
 */
function appendChild(parent, child) {
    if (child === null || child === undefined || child === false)
        return;
    if (Array.isArray(child)) {
        for (const item of child)
            appendChild(parent, item);
        return;
    }
    if (typeof child === 'string' || typeof child === 'number') {
        parent.appendChild(document.createTextNode(String(child)));
        return;
    }
    parent.appendChild(child);
}
export function h(tag, props, ...children) {
    const element = document.createElement(tag);
    if (props) {
        if (props.class !== undefined)
            element.className = props.class;
        if (props.text !== undefined)
            element.textContent = props.text;
        if (props.style !== undefined) {
            if (typeof props.style === 'string')
                element.style.cssText = props.style;
            else
                Object.assign(element.style, props.style);
        }
        if (props.dataset) {
            for (const [key, value] of Object.entries(props.dataset)) {
                element.dataset[key] = value;
            }
        }
        if (props.aria) {
            for (const [key, value] of Object.entries(props.aria)) {
                element.setAttribute(key.startsWith('aria-') ? key : `aria-${key}`, value);
            }
        }
        if (props.attrs) {
            for (const [key, value] of Object.entries(props.attrs)) {
                if (value === null || value === false)
                    continue;
                element.setAttribute(key, value === true ? '' : String(value));
            }
        }
        if (props.props) {
            Object.assign(element, props.props);
        }
        if (props.on) {
            for (const [name, handler] of Object.entries(props.on)) {
                if (typeof handler === 'function') {
                    element.addEventListener(name, handler);
                }
            }
        }
    }
    for (const child of children)
        appendChild(element, child);
    return element;
}
const SVG_NS = 'http://www.w3.org/2000/svg';
export function svg(tag, props, ...children) {
    const element = document.createElementNS(SVG_NS, tag);
    if (props) {
        if (props.class !== undefined)
            element.setAttribute('class', props.class);
        if (props.attrs) {
            for (const [key, value] of Object.entries(props.attrs)) {
                element.setAttribute(key, String(value));
            }
        }
        if (props.on) {
            for (const [name, handler] of Object.entries(props.on)) {
                element.addEventListener(name, handler);
            }
        }
    }
    for (const child of children)
        appendChild(element, child);
    return element;
}
/** Removes every child of a node without touching the node itself. */
export function clear(node) {
    while (node.firstChild)
        node.removeChild(node.firstChild);
}
export function replaceChildren(node, ...children) {
    clear(node);
    for (const child of children)
        appendChild(node, child);
}
export function qs(selector, root = document) {
    return root.querySelector(selector);
}
/** Waits for the next paint — used to trigger enter animations reliably. */
export function nextFrame(callback) {
    requestAnimationFrame(() => requestAnimationFrame(callback));
}
/** Escape-and-focus trap helper for modals. */
export function focusFirst(container) {
    const target = container.querySelector('input:not([type="hidden"]), textarea, select, button, [tabindex]:not([tabindex="-1"])');
    target?.focus();
}
//# sourceMappingURL=dom.js.map