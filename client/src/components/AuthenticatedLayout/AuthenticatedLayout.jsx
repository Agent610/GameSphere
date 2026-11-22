import { Outlet } from "react-router-dom";
import Header from "../Header/Header.jsx";
import Footer from "../Footer/Footer.jsx";

function AuthenticatedLayout({ user, onLogout }) {
  return (
    <>
      <Header user={user} onLogout={onLogout} />

      <Outlet />

      <Footer />
    </>
  );
}

export default AuthenticatedLayout;
