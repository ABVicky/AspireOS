import '@fontsource-variable/instrument-sans/wdth.css';
import './style.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { App } from './App';
import { Boundary } from './leave';
import { startPwa } from './pwa';
import { NotesProvider, SessionProvider } from './state';
startPwa();
// This kind of router can hold back a page change, so typed work is not lost. The pages themselves are in App.tsx.
const router = createBrowserRouter([{ path: '*', element: <NotesProvider><SessionProvider><App /></SessionProvider></NotesProvider> }]);
createRoot(document.getElementById('root')!).render(<StrictMode><Boundary at="" whole><RouterProvider router={router} /></Boundary></StrictMode>);
