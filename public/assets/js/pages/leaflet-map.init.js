var osmUrl = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
var osmAttribution = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
var cartoUrl = "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png";
var cartoAttribution = osmAttribution + ' &copy; <a href="https://carto.com/attributions">CARTO</a>';

function addOsmLayer(map) {
    return L.tileLayer(osmUrl, {
        maxZoom: 19,
        attribution: osmAttribution
    }).addTo(map);
}

var mymap = L.map("leaflet-map").setView([51.505, -0.09], 13);
addOsmLayer(mymap);

var markermap = L.map("leaflet-map-marker").setView([51.505, -0.09], 13);
addOsmLayer(markermap);
L.marker([51.5, -0.09]).addTo(markermap);
L.circle([51.508, -0.11], {
    color: "#0ab39c",
    fillColor: "#0ab39c",
    fillOpacity: 0.5,
    radius: 500
}).addTo(markermap);
L.polygon([[51.509, -0.08], [51.503, -0.06], [51.51, -0.047]], {
    color: "#405189",
    fillColor: "#405189"
}).addTo(markermap);

var popupmap = L.map("leaflet-map-popup").setView([51.505, -0.09], 13);
addOsmLayer(popupmap);
L.marker([51.5, -0.09]).addTo(popupmap).bindPopup("<b>Hello world!</b><br />I am a popup.").openPopup();
L.circle([51.508, -0.11], 500, {
    color: "#f06548",
    fillColor: "#f06548",
    fillOpacity: 0.5
}).addTo(popupmap).bindPopup("I am a circle.");
L.polygon([[51.509, -0.08], [51.503, -0.06], [51.51, -0.047]], {
    color: "#405189",
    fillColor: "#405189"
}).addTo(popupmap).bindPopup("I am a polygon.");
var popup = L.popup();

var customiconsmap = L.map("leaflet-map-custom-icons").setView([51.5, -0.09], 13);
addOsmLayer(customiconsmap);
var LeafIcon = L.Icon.extend({
    options: {
        iconSize: [45, 45],
        iconAnchor: [22, 94],
        popupAnchor: [-3, -76]
    }
});
var greenIcon = new LeafIcon({ iconUrl: "assets/images/logo-sm.png" });

var interactivemap = L.map("leaflet-map-interactive-map").setView([37.8, -96], 4);
L.tileLayer(cartoUrl, {
    maxZoom: 20,
    attribution: cartoAttribution
}).addTo(interactivemap);

function getColor(density) {
    return density > 1000 ? "#405189" :
        density > 500 ? "#516194" :
        density > 200 ? "#63719E" :
        density > 100 ? "#7480A9" :
        density > 50 ? "#8590B4" :
        density > 20 ? "#97A0BF" : "#A8B0C9";
}

function style(feature) {
    return {
        weight: 2,
        opacity: 1,
        color: "white",
        dashArray: "3",
        fillOpacity: 0.7,
        fillColor: getColor(feature.properties.density)
    };
}

var geojson = L.geoJson(statesData, { style: style }).addTo(interactivemap);
var cities = L.layerGroup();
L.marker([39.61, -105.02]).bindPopup("This is Littleton, CO.").addTo(cities);
L.marker([39.74, -104.99]).bindPopup("This is Denver, CO.").addTo(cities);
L.marker([39.73, -104.8]).bindPopup("This is Aurora, CO.").addTo(cities);
L.marker([39.77, -105.23]).bindPopup("This is Golden, CO.").addTo(cities);

var grayscale = L.tileLayer(cartoUrl, {
    maxZoom: 20,
    attribution: cartoAttribution
});
var streets = L.tileLayer(osmUrl, {
    maxZoom: 19,
    attribution: osmAttribution
});
var layergroupcontrolmap = L.map("leaflet-map-group-control", {
    center: [39.73, -104.99],
    zoom: 10,
    layers: [streets, cities]
});
var baseLayers = {
    Grayscale: grayscale,
    Streets: streets
};
var overlays = { Cities: cities };
L.control.layers(baseLayers, overlays).addTo(layergroupcontrolmap);
