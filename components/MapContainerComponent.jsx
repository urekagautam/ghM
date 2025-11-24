"use client"

import { useEffect, useRef, useMemo, useState } from "react"
import "leaflet/dist/leaflet.css"
import "./MapContainerComponent.css"
import { realtimeDb } from "../lib/firebase"
import { ref, onValue, off } from "firebase/database"

const MapContainerComponent = () => {
  const mapRef = useRef(null)
  const mapContainerRef = useRef(null)
  const userMarkerRef = useRef(null)
  const leafletMarkersRef = useRef([])
  const heatmapCirclesRef = useRef([])
  const baseIconSize = 20

  const [heatmapData, setHeatmapData] = useState([])

  useEffect(() => {
    let qrData = null
    let scannedData = null
    let qrDataHandler = null
    let scannedDataHandler = null

    const processHeatmapData = () => {
      if (!qrData || !scannedData) return

      try {
        const qrArray = Object.entries(qrData)
        const scannedArray = Object.entries(scannedData)
        if (qrArray.length === 0 || scannedArray.length === 0) return

        const [firstScanKey, firstScan] = scannedArray[0]

        // Detect the field that references QR codes
        let qrRefField = ["qr_id", "qrId", "qrName", "qrCode"].find((f) => f in firstScan)
        if (!qrRefField) {
          qrRefField = Object.keys(firstScan).find(
            (k) => k.toLowerCase().includes("qr") || k.toLowerCase().includes("id")
          )
        }

        const dynamicHeatmap = qrArray.map(([qrKey, qr]) => {
          const matchingScans = scannedArray.filter(([scanKey, scan]) => {
            const scanQRRefClean = String(scan[qrRefField]).split(",")[0].trim()
            const qrNameClean = String(qr.name).trim()
            return scanQRRefClean === qrNameClean
          })

          const uniqueUserIds = new Set()
          matchingScans.forEach(([, scan]) => {
            const userId = scan.userId 
            if (userId) uniqueUserIds.add(userId)
          })

          const total_count = uniqueUserIds.size

          return {
            id: qr.id,
            latitude: Number.parseFloat(qr.latitude),
            longitude: Number.parseFloat(qr.longitude),
            total_count,
         /*    location_name: qr.name,
            picture: qr.picture || "",
            description: qr.description || "",
            points: qr.points || 0, */
          }
        })

        // ONLY log unique users per location
        dynamicHeatmap.forEach((item) => {
          console.log(`[v0] ${item.location_name}: ${item.total_count} unique users scanned.`)
        })

        setHeatmapData(dynamicHeatmap)
      } catch (error) {
        console.error("[v0] Error processing heatmap:", error)
      }
    }

    const qrDataRef = ref(realtimeDb, "QR-Data")
    const scannedRef = ref(realtimeDb, "scannedQRCodes")

    qrDataHandler = (snapshot) => {
      qrData = snapshot.val() || {}
      processHeatmapData()
    }

    scannedDataHandler = (snapshot) => {
      scannedData = snapshot.val() || {}
      processHeatmapData()
    }

    onValue(qrDataRef, qrDataHandler)
    onValue(scannedRef, scannedDataHandler)

    return () => {
      if (qrDataHandler) off(qrDataRef, "value", qrDataHandler)
      if (scannedDataHandler) off(scannedRef, "value", scannedDataHandler)
    }
  }, [])

  const markersData = useMemo(() => heatmapData || [], [heatmapData])

  useEffect(() => {
    if (!mapContainerRef.current || markersData.length === 0) return

    let L
    ;(async () => {
      L = await import("leaflet")

      delete L.Icon.Default.prototype._getIconUrl
      L.Icon.Default.mergeOptions({
        iconUrl: "/leaflet/marker-icon.png",
        iconRetinaUrl: "/leaflet/marker-icon-2x.png",
        shadowUrl: "/leaflet/marker-shadow.png",
      })

      if (!mapRef.current) {
        const map = L.map(mapContainerRef.current, {
          center: [27.7172, 85.324],
          zoom: 14,
          attributionControl: false,
        })
        mapRef.current = map

        L.tileLayer("https://api.maptiler.com/maps/streets/{z}/{x}/{y}.png?key=fHh0zzokwglJQodFW9Ot", {
          attribution: "",
        }).addTo(map)

        map.on("zoom", () => {
          const zoom = map.getZoom()
          const scale = zoom / 14
          const newSize = baseIconSize * scale
          leafletMarkersRef.current.forEach((marker) => marker.setIcon(createQrIcon(newSize, L)))
        })

        if (navigator.geolocation) {
          navigator.geolocation.watchPosition(
            ({ coords: { latitude: lat, longitude: lng } }) => {
              if (!userMarkerRef.current) {
                const userMarker = L.circleMarker([lat, lng], {
                  radius: 4,
                  color: "red",
                  weight: 2,
                  opacity: 1,
                  fillOpacity: 0.8,
                }).addTo(map)
                userMarker.bindPopup("<b>You are here!</b>")
                userMarkerRef.current = userMarker
                userMarker.openPopup()
              } else {
                userMarkerRef.current.setLatLng([lat, lng])
              }
            },
            (err) => console.error("Geolocation error:", err),
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
          )
        }
      }

      function createQrIcon(size, L) {
        return L.icon({
          iconUrl: "/images/navPointLogo.png",
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
          popupAnchor: [size / 2 + 15, 0],
          className: "qr-marker",
        })
      }

      leafletMarkersRef.current.forEach((m) => m.remove())
      heatmapCirclesRef.current.forEach((c) => c.remove())
      leafletMarkersRef.current = []
      heatmapCirclesRef.current = []

      const maxScans = Math.max(...markersData.map((m) => m.total_count), 1)

      markersData.forEach((m) => {
        const marker = L.marker([m.latitude, m.longitude], { icon: createQrIcon(baseIconSize, L) }).addTo(mapRef.current)

        marker.on("click", () => {
          const popupHTML = `
            <div class="popup-scanner-style">
              <div class="popup-content-wrapper">
                <div class="popup-image-container">
                  ${m.picture ? `<img src="${m.picture}" class="popup-image" />` : ""}
                </div>
                <div class="popup-title">${m.location_name}</div>
                <div class="popup-points">Points: ${m.points}</div>
                <div class="popup-description"><strong>Scans:</strong> ${m.total_count}</div>
                <hr>
                <div class="popup-description">${m.description}</div>
                <div class="popup-btn-container">
                  <button id="popup-close-${m.id}" class="popup-close-btn">Close</button>
                </div>
              </div>
            </div>
          `
          document.body.insertAdjacentHTML("beforeend", popupHTML)
          document.getElementById(`popup-close-${m.id}`)?.addEventListener("click", () => {
            document.querySelector(".popup-scanner-style")?.remove()
          })
        })

        leafletMarkersRef.current.push(marker)

        const intensity = m.total_count / maxScans
        let color
        if (intensity < 0.33) {
          const ratio = intensity / 0.33
          color = `rgb(${Math.floor(255 * ratio)}, 255, 0)`
        } else if (intensity < 0.66) {
          const ratio = (intensity - 0.33) / 0.33
          color = `rgb(255, ${Math.floor(255 * (1 - ratio))}, 0)`
        } else {
          const ratio = (intensity - 0.66) / 0.34
          color = `rgb(255, ${Math.floor(100 * (1 - ratio))}, 0)`
        }

        const radius = 10 + intensity * 20

        const circle = L.circle([m.latitude, m.longitude], {
          radius,
          color,
          fillColor: color,
          fillOpacity: 0.6,
          weight: 2,
          stroke: true,
        }).addTo(mapRef.current)

        heatmapCirclesRef.current.push(circle)
      })
    })()
  }, [markersData])

  return (
    <div className="map-wrapper">
      <div className="map-container" ref={mapContainerRef}></div>
    </div>
  )
}

export default MapContainerComponent
