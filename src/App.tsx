import { useState } from "react";
import { AuthScreen } from "./pages/AuthScreen";
import { AppShell } from "./components/layout/AppShell";

function App() {
  const [authed, setAuthed] = useState(false);

  if (!authed) {
    return <AuthScreen onSuccess={() => setAuthed(true)} />;
  }

  return <AppShell />;
}

export default App;
