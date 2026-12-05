import React from "react";
import ReactDOM from "react-dom/client";
import App from "./views/App";
import "./styles.css";
import { LocaleProvider } from "./i18n";
import { ModalProvider } from "./components/modal/ModalProvider";

ReactDOM.createRoot(document.getElementById("root")!).render(<React.StrictMode><LocaleProvider><ModalProvider><App /></ModalProvider></LocaleProvider></React.StrictMode>);
