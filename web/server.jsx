import { renderToString } from 'react-dom/server';
import App, { PAGES } from './App.jsx';
export { PAGES };
export const render = (page, release) => renderToString(<App page={page} release={release} />);
