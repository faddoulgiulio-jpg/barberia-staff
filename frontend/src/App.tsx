import { Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import ClerkAuthProvider from "@/components/auth/ClerkAuthProvider";
import Gate from "@/components/auth/RequireAuth";
import ThemeApplier from "@/components/ThemeApplier";
import PushSync from "@/components/PushSync";
import Waitlist from "@/pages/Waitlist";
import Home from "@/pages/Home";
import Book from "@/pages/Book";
import MyBookings from "@/pages/MyBookings";
import Loyalty from "@/pages/Loyalty";
import InfoPage from "@/pages/Info";
import Messages from "@/pages/Messages";
import Profile from "@/pages/Profile";
import StaffAgenda from "@/pages/StaffAgenda";
import StaffClients from "@/pages/StaffClients";
import StaffMessages from "@/pages/StaffMessages";
import StaffSettings from "@/pages/StaffSettings";
import { SignInPage, SignUpPage } from "@/pages/Auth";

// One <Route> per page in src/pages; BrowserRouter already wraps this in main.tsx.
export default function App() {
  return (
    <ClerkAuthProvider>
      <ThemeApplier />
      <PushSync />
      <Routes>
        <Route path="/sign-in/*" element={<SignInPage />} />
        <Route path="/sign-up/*" element={<SignUpPage />} />
        <Route path="/" element={<Gate mode="public"><Home /></Gate>} />
        <Route path="/prenota/:serviceId" element={<Gate mode="public"><Book /></Gate>} />
        <Route path="/info" element={<Gate mode="public"><InfoPage /></Gate>} />
        <Route path="/appuntamenti" element={<Gate guestText="Accedi per vedere e gestire le tue prenotazioni"><MyBookings /></Gate>} />
        <Route path="/avvisami" element={<Gate guestText="Accedi per salvare un avviso sui posti liberi"><Waitlist /></Gate>} />
        <Route path="/tessera" element={<Gate guestText="Accedi per raccogliere i bollini della tessera fedeltà"><Loyalty /></Gate>} />
        <Route path="/messaggi" element={<Gate guestText="Accedi per leggere i messaggi della barberia"><Messages /></Gate>} />
        <Route path="/profilo" element={<Gate guestText="Accedi per gestire il tuo profilo"><Profile /></Gate>} />
        <Route path="/staff" element={<Gate mode="staff"><StaffAgenda /></Gate>} />
        <Route path="/staff/clienti" element={<Gate mode="staff"><StaffClients /></Gate>} />
        <Route path="/staff/messaggi" element={<Gate mode="staff"><StaffMessages /></Gate>} />
        <Route path="/staff/impostazioni" element={<Gate mode="staff"><StaffSettings /></Gate>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster richColors theme="dark" mobileOffset={{ bottom: 112 }} />
    </ClerkAuthProvider>
  );
}
