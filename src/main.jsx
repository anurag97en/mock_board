import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

createRoot(document.getElementById('root')).render(<App />);

// Offline support (only where service workers are allowed — e.g. on Netlify, not inside embeds).
if ('serviceWorker' in navigator && !import.meta.env.DEV && !import.meta.env.VITE_PREVIEW) {
  addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
