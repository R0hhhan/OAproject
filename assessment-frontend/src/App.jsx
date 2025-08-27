import { BrowserRouter as Router, Routes, Route, Link } from 'react-router-dom'
import LoginPage from './LoginPage.jsx';
import AdminPage from './AdminPage.jsx';
import HomePage from './HomePage.jsx';
import TestPage from './TestPage.jsx';
import FeedbackPage from './FeedbackPage.jsx';
import './App.css'

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/test" element={<TestPage />} />
        <Route path="/feedback" element={<FeedbackPage />} />
      </Routes>
    </Router>
  );
}

export default App
