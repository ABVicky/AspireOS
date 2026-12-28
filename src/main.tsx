import '@fontsource-variable/instrument-sans/wdth.css';
import './style.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import { NotesProvider, SessionProvider } from './state';
createRoot(document.getElementById('root')!).render(<StrictMode><BrowserRouter><NotesProvider><SessionProvider><App /></SessionProvider></NotesProvider></BrowserRouter></StrictMode>);
