// Krijtje: de zoomreparatie van het puntenboek (skore.css) geldt alleen als
// ze in het menu aan staat; de regels hangen aan deze klasse.
KrijtjeAan("skoreZoom").then((aan) => { if (aan) document.documentElement.classList.add("kr-zoom"); });
