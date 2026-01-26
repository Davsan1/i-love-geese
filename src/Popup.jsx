import React from "react";

export default function Popup() {
  const [enabled, setEnabled] = React.useState(true);
  const [scale, setScale] = React.useState(1);

  React.useEffect(() => {
    chrome.storage.sync.get(
      { gooseEnabled: true, gooseScale: 1 },
      (items) => {
        setEnabled(items.gooseEnabled);
        setScale(items.gooseScale);
      }
    );
  }, []);

  const onToggle = (event) => {
    const nextEnabled = event.target.checked;
    setEnabled(nextEnabled);
    chrome.storage.sync.set({ gooseEnabled: nextEnabled });
  };

  const onScaleChange = (event) => {
    const nextScale = Number(event.target.value);
    setScale(nextScale);
    chrome.storage.sync.set({ gooseScale: nextScale });
  };

  return (
    <main className="popup">
      <h1>Goose Chase</h1>
      <label className="toggle">
        <span>Enable goose</span>
        <input
          type="checkbox"
          checked={enabled}
          onChange={onToggle}
        />
      </label>
      <div className="scale">
        <div className="scale-row">
          <span>Goose size</span>
          <strong>{Math.round(scale * 100)}%</strong>
        </div>
        <input
          type="range"
          min="0.5"
          max="2"
          step="0.05"
          value={scale}
          onChange={onScaleChange}
        />
      </div>
    </main>
  );
}
