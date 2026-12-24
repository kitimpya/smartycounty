import { html, render } from '../lib/dom.js';
import * as text from '../../shared/info.js';

const page = ({ title, body }) => ({ title, render(el) { render(el, html`<div class="wrap page prose"><h1>${title}</h1>${body}</div>`); } });
export const howTo = page(text.howTo), privacy = page(text.privacy), terms = page(text.terms);
