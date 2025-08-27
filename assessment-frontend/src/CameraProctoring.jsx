import React, { useEffect, useRef, useState } from "react";
import { Camera } from "@mediapipe/camera_utils";
import { FaceMesh } from "@mediapipe/face_mesh";
import { Shield, Users, AlertTriangle, Camera as CamIcon, CameraOff, X } from "lucide-react";

function CameraProctoring({ onViolation, running }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const previewRef = useRef(null);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [faceCount, setFaceCount] = useState(0);
  const [violations, setViolations] = useState([]);
  const [showPreview, setShowPreview] = useState(false);


  useEffect(() => {
    if (!running) return;

    let cameraInstance = null;
    let faceMeshInstance = null;

    const setupFaceMesh = async () => {
      faceMeshInstance = new FaceMesh({
        locateFile: (file) =>
          `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`,
      });

      faceMeshInstance.setOptions({
        maxNumFaces: 4,
        refineLandmarks: true,
        minDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });

      faceMeshInstance.onResults(onResults);

      if (videoRef.current) {
        cameraInstance = new Camera(videoRef.current, {
          onFrame: async () => {
            await faceMeshInstance.send({ image: videoRef.current });
          },
          width: 640,
          height: 480,
        });
        cameraInstance.start();
        setCameraEnabled(true);
      }
    };

    const onResults = (results) => {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext("2d");
    
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
    
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(results.image, 0, 0, canvas.width, canvas.height);
    
      if (results.multiFaceLandmarks) {
        setFaceCount(results.multiFaceLandmarks.length);
      } else {
        setFaceCount(0);
      }
    
      if (results.multiFaceLandmarks?.length > 1) {
        const violation = {
          type: "multiple_faces",
          message: `Multiple faces detected: ${results.multiFaceLandmarks.length}`,
          timestamp: new Date().toLocaleTimeString(),
          severity: "high",
        };
        setViolations((prev) => [...prev, violation]);
        onViolation?.(violation);
      } else if (!results.multiFaceLandmarks?.length) {
        const violation = {
          type: "no_face",
          message: "No face detected",
          timestamp: new Date().toLocaleTimeString(),
          severity: "medium",
        };
        setViolations((prev) => [...prev, violation]);
        onViolation?.(violation);
      }
    };

    setupFaceMesh();

    return () => {
      if (cameraInstance) cameraInstance.stop();
      setCameraEnabled(false);
      setShowPreview(false);
    };
  }, [running, onViolation]);

  const togglePreview = () => {
    setShowPreview(!showPreview);
  };



  if (!running) return null;

  return (
    <>
      {/* Main control panel - minimal without preview */}
      <div className="fixed top-20 right-4 z-40 bg-gray-900 rounded-lg shadow-lg border border-gray-700 p-3 w-72">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-blue-400" />
            <span className="text-xs text-white font-medium">Face Tracking</span>
          </div>
          <button
            onClick={togglePreview}
            className="p-1 rounded hover:bg-gray-700 transition-colors"
          >
            {cameraEnabled ? (
              <CamIcon className="w-4 h-4 text-green-400" />
            ) : (
              <CameraOff className="w-4 h-4 text-red-400" />
            )}
          </button>
        </div>

        {/* Hidden video element */}
        <video
          ref={videoRef}
          className="hidden"
          autoPlay
          playsInline
          muted
        />
        
        {/* Canvas for processing */}
        <canvas
          ref={canvasRef}
          className="hidden"
        />

        {violations.length > 0 && (
          <div className="mt-2 text-xs text-red-400 flex items-center gap-2">
            <AlertTriangle className="w-3 h-3" />
            {violations[violations.length - 1].message}
          </div>
        )}
      </div>

      {/* Movable pop-out video preview */}
      {showPreview && (
        <div
          ref={previewRef}
          className="fixed z-[10000] bg-gray-900 rounded-lg shadow-2xl border border-gray-700 select-none top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2"
        >
          {/* Header */}
          <div className="flex items-center justify-between p-2 bg-gray-800 rounded-t-lg">
            <div className="flex items-center gap-2">
              <CamIcon className="w-4 h-4 text-green-400" />
              <span className="text-white text-sm font-medium">Camera</span>
            </div>
            <button
              onClick={togglePreview}
              className="p-1 rounded hover:bg-gray-700 transition-colors text-gray-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          
          {/* Video preview content */}
          <div className="p-3">
            <div className="relative">
              <canvas
                className="w-80 h-60 rounded border border-gray-700 object-cover"
                style={{ transform: 'scaleX(-1)' }}
                ref={(el) => {
                  if (el && canvasRef.current) {
                    const ctx = el.getContext('2d');
                    const sourceCanvas = canvasRef.current;
                    el.width = 320;
                    el.height = 240;
                    
                    const updatePreview = () => {
                      if (showPreview && sourceCanvas.width > 0) {
                        ctx.clearRect(0, 0, el.width, el.height);
                        ctx.drawImage(sourceCanvas, 0, 0, el.width, el.height);
                      }
                      requestAnimationFrame(updatePreview);
                    };
                    updatePreview();
                  }
                }}
              />
              
              {/* Status overlays */}
              <div className="absolute top-2 left-2 bg-black bg-opacity-70 rounded px-2 py-1 text-white text-xs flex items-center gap-1">
                <Users className="w-3 h-3" />
                {faceCount}
              </div>
              
              {violations.length > 0 && (
                <div className="absolute bottom-2 left-2 bg-red-600 bg-opacity-80 rounded px-2 py-1 text-white text-xs flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  {violations[violations.length - 1].type.replace('_', ' ')}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export { CameraProctoring };