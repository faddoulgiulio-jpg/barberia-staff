import { Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import ClerkAuthProvider from "@/components/auth/ClerkAuthProvider";
import RequireAuth from "@/components/auth/RequireAuth";
import Home from "@/pages/Home";
import Book from "@/pages/Book";
import MyBookings from "@/pages/MyBookings";
import Profile from "@/pages/Profile";
import StaffAgenda from "@/pages/StaffAgenda";
import StaffSettings from "@/pages/StaffSettings";
import { SignInPage, SignUpPage } from "@/pages/Auth";

// One <Route> per page in src/pages; BrowserRouter already wraps this in main.tsx.
export default function App() {
  return (
    <ClerkAuthProvider>
      <Routes>
        <Route path="/sign-in/*" element={<SignInPage />} />
        <Route path="/sign-up/*" element={<SignUpPage />} />
        <Route path="/" element={<RequireAuth><Home /></RequireAuth>} />
        <Route path="/prenota/:serviceId" element={<RequireAuth><Book /></RequireAuth>} />
        <Route path="/appuntamenti" element={<RequireAuth><MyBookings /></RequireAuth>} />
        <Route path="/profilo" element={<RequireAuth><Profile /></RequireAuth>} />
        <Route path="/staff" element={<RequireAuth staff><StaffAgenda /></RequireAuth>} />
        <Route path="/staff/impostazioni" element={<RequireAuth staff><StaffSettings /></RequireAuth>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster richColors />
    </ClerkAuthProvider>
  );
}
