import { Link } from "react-router-dom";
import usePickers from "../hooks/usePickers.js";
import PickerForm from "../components/PickerForm.jsx";
import PickerRow from "../components/PickerRow.jsx";

export default function PickersPage() {
  const { pickers, loading, error, reload, deletePicker, togglePicker } = usePickers();

  return (
    <main className="main">
      <Link to="/">← Back to shop</Link>
      <h1>👥 Pickers</h1>
      <PickerForm onCreated={reload} />
      {error && <p style={{ color: "red" }}>Error: {error}</p>}
      <button onClick={reload}>Refresh</button>
      {loading ? (
        <p>Loading pickers...</p>
      ) : (
        <ul>
          {pickers.map((p) => (
            <PickerRow key={p.id} picker={p} onDelete={deletePicker} onToggleActive={togglePicker} />
          ))}
        </ul>
      )}
    </main>
  );
}