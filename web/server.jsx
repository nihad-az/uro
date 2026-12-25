import { renderToString } from 'react-dom/server';
import App, { FAQS, PAGES } from './App.jsx';
export { FAQS, PAGES };
export const render = (page, release, ads) => renderToString(<App page={page} release={release} ads={ads} />);
