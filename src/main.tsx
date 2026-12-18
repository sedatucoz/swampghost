import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {installGlobalTouchFeedback} from './game/touchFeedback';

installGlobalTouchFeedback(document);

createRoot(document.getElementById('root')!).render(<App />);
