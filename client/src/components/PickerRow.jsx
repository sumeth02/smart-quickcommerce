import PropTypes from "prop-types";

export default function PickerRow({ picker, onDelete, onToggleActive }) {
  return (
    <li>
      <strong>{picker.name}</strong> <span>{picker.active ? "active" : "inactive"}</span>{" "}
      <button onClick={() => onToggleActive(picker.id, !picker.active)}>Toggle active</button>{" "}
      <button onClick={() => onDelete(picker.id)}>Delete</button>
    </li>
  );
}

PickerRow.propTypes = {
  picker: PropTypes.shape({
    id: PropTypes.number.isRequired,
    name: PropTypes.string.isRequired,
    darkStoreId: PropTypes.number,
    active: PropTypes.bool
  }).isRequired,
  onDelete: PropTypes.func.isRequired,
  onToggleActive: PropTypes.func.isRequired
};