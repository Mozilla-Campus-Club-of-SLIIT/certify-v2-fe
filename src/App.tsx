import { BrowserRouter, Route, Routes } from "react-router-dom";
import AppLayout from "./components/AppLayout";
import AuthProvider from "./components/AuthProvider";
import ProtectedRoute from "./components/ProtectedRoute";
import HomePage from "./pages/HomePage";
import VerificationPage from "./pages/VerificationPage";
import PreviewPage from "./pages/PreviewPage";
import IssueCertificatePage from "./pages/admin/IssueCertificatePage";
import TemplateUploadPage from "./pages/admin/TemplateUploadPage";
import BadgeTemplateUploadPage from "./pages/admin/BadgeTemplateUploadPage";
import IssueBadgePage from "./pages/admin/IssueBadgePage";
import AdminDashboardPage from "./pages/admin/AdminDashboardPage";
import BadgeVerifyPage from "./pages/BadgeVerifyPage";
import TemplateLibraryPage from "./pages/admin/TemplateLibraryPage";
import CertificateListPage from "./pages/admin/CertificateListPage";
import BulkIssueCertificatesPage from "./pages/admin/BulkIssueCertificatesPage";

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppLayout>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="verify" element={<VerificationPage />} />
            <Route path="certificates/:id" element={<PreviewPage />} />
            <Route path="badges/verify" element={<BadgeVerifyPage />} />

            <Route element={<ProtectedRoute />}>
              <Route path="admin" element={<AdminDashboardPage />} />
              <Route path="admin/certificates" element={<CertificateListPage />} />
              <Route path="admin/certificates/new" element={<IssueCertificatePage />} />
              <Route path="admin/certificates/bulk" element={<BulkIssueCertificatesPage />} />
              <Route path="admin/templates" element={<TemplateLibraryPage key="certificate" kind="certificate" />} />
              <Route path="admin/templates/new" element={<TemplateUploadPage />} />
              <Route path="admin/badges/new" element={<IssueBadgePage />} />
              <Route path="admin/badges/templates" element={<TemplateLibraryPage key="badge" kind="badge" />} />
              <Route path="admin/badges/templates/new" element={<BadgeTemplateUploadPage />} />
            </Route>
          </Routes>
        </AppLayout>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
