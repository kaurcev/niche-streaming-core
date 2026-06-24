import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Viewer from './Viewer';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Viewer />} />
      </Routes>
    </BrowserRouter>
  );
}
export default App;