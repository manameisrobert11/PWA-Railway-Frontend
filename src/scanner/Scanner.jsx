import React, { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';

export default function Scanner({ onDetected }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const controlsRef = useRef(null);
  const sessionRef = useRef(0);
  const detectedRef = useRef(onDetected);
  const lastReadRef = useRef({ text: '', at: 0 });
  const [state, setState] = useState('idle');
  const [message, setMessage] = useState('Ready when you are');
  const [torchAvailable, setTorchAvailable] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [zoomRange, setZoomRange] = useState(null);
  const [zoom, setZoom] = useState(1);
  detectedRef.current = onDetected;

  const releaseCamera = () => {
    sessionRef.current += 1;
    controlsRef.current?.stop();
    controlsRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  };

  useEffect(() => () => releaseCamera(), []);

  const startScanner = async () => {
    const session = ++sessionRef.current;
    if (!navigator.mediaDevices?.getUserMedia) {
      setState('error');
      setMessage('Camera unavailable. Open this app over HTTPS or on localhost.');
      return;
    }
    setState('starting');
    setMessage('Starting camera…');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      if (session !== sessionRef.current) { stream.getTracks().forEach((track) => track.stop()); return; }
      streamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      const caps = track.getCapabilities?.() || {};
      const settings = track.getSettings?.() || {};
      setTorchAvailable(caps.torch === true);
      setTorchOn(false);
      if (caps.zoom && typeof caps.zoom.min === 'number' && caps.zoom.max > caps.zoom.min) {
        setZoomRange(caps.zoom);
        setZoom(settings.zoom || caps.zoom.min);
      } else setZoomRange(null);
      try { await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch { /* Optional camera capability. */ }
      if (session !== sessionRef.current) return;
      const hints = new Map([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.QR_CODE]], [DecodeHintType.TRY_HARDER, true]]);
      const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 100, delayBetweenScanSuccess: 500 });
      const controls = await reader.decodeFromStream(stream, videoRef.current, (result) => {
        if (!result || session !== sessionRef.current) return;
        const text = result.getText();
        const now = Date.now();
        if (!text || (lastReadRef.current.text === text && now - lastReadRef.current.at < 2000)) return;
        lastReadRef.current = { text, at: now };
        setMessage('QR code detected');
        detectedRef.current?.(text);
      });
      if (session !== sessionRef.current) { controls.stop(); return; }
      controlsRef.current = controls;
      setState('active');
      setMessage('Point your camera at a QR code');
    } catch (error) {
      if (session !== sessionRef.current) return;
      releaseCamera();
      setState('error');
      setMessage(error.name === 'NotAllowedError' ? 'Camera permission denied. Allow camera access in your browser settings.' : error.name === 'NotFoundError' ? 'No camera found on this device.' : 'Could not start the camera. Please try again.');
    }
  };

  const stopScanner = () => {
    releaseCamera();
    setState('idle');
    setMessage('Camera stopped');
    setTorchOn(false);
    setTorchAvailable(false);
    setZoomRange(null);
  };
  const changeSetting = async (setting) => {
    try { await streamRef.current?.getVideoTracks()[0]?.applyConstraints({ advanced: [setting] }); return true; }
    catch { setMessage('This camera setting could not be changed.'); return false; }
  };
  const active = state === 'active';
  return (
    <div className="scanner">
      <div className={`scanner-view ${active ? 'is-active' : ''}`}>
        <video ref={videoRef} muted playsInline autoPlay aria-label="Camera preview" onClick={() => changeSetting({ focusMode: 'continuous' })} />
        {active ? <><div className="scanner-shade" /><div className="scanner-frame"><span className="scanner-sweep" /></div><div className="scanner-view-label"><span /> LIVE CAMERA</div></> : <div className="scanner-placeholder"><div className="scanner-camera-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 7h3l1.5-2h7L17 7h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="3.5"/></svg></div><strong>Ready to scan</strong><span>Start your camera to scan a QR code</span></div>}
      </div>
      <div className="scanner-status" role="status"><span className={active ? 'scanner-status-dot active' : 'scanner-status-dot'} />{message}</div>
      {active && (torchAvailable || zoomRange) && <div className="scanner-tools">
        {torchAvailable && <button type="button" className="scanner-tool" aria-pressed={torchOn} onClick={async () => { if (await changeSetting({ torch: !torchOn })) setTorchOn(!torchOn); }}>{torchOn ? 'Light on' : 'Light off'}</button>}
        {zoomRange && <label className="scanner-zoom">Zoom <input type="range" min={zoomRange.min} max={zoomRange.max} step={zoomRange.step || 0.1} value={zoom} onChange={async (e) => { const value = Number(e.target.value); if (await changeSetting({ zoom: value })) setZoom(value); }} /><span>{zoom.toFixed(1)}×</span></label>}
      </div>}
      <button type="button" className={`btn scanner-action ${active ? 'btn-outline' : ''}`} disabled={state === 'starting'} onClick={active ? stopScanner : startScanner}>{state === 'starting' ? 'Starting camera…' : active ? 'Stop camera' : 'Start scanner'}</button>
      <p className="scanner-tip">Keep the QR code inside the frame. Use good lighting and hold steady.</p>
    </div>
  );
}
