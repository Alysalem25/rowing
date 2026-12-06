"use client";
import { exportData, importData } from "@/lib/store";

export default function Backup() {
  async function onFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await importData(file);
      location.reload();
    } catch {
      alert("That file is not a valid backup.");
    }
  }
  return (
    <div className="backup">
      <button className="ghost" onClick={exportData}>⬇ Export backup</button>
      <label className="ghost">
        ⬆ Import backup
        <input type="file" accept="application/json" onChange={onFile} hidden />
      </label>
    </div>
  );
}