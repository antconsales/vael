// Check what data animae have in the API snapshot
const res = await fetch('http://localhost:3000/api/stream')
const data = await res.json()

if (data.animae) {
  console.log('Total animae:', data.animae.length)
  const sample = data.animae.slice(0, 3)
  for (const [i, a] of sample.entries()) {
    console.log(`\nAnima ${i}:`, JSON.stringify({
      id: a.id?.substring(0, 8),
      pos: a.position,
      hasMorphology: !!a.morphology,
      shapeType: a.morphology?.shapeType,
      hasBody: !!a.body,
      appendageCount: a.body?.appendages?.length || 0,
      appendageTypes: (a.body?.appendages || []).map(ap => ap.type),
      energy: a.energy,
      state: a.state,
    }, null, 2))
  }
} else {
  console.log('Keys:', Object.keys(data))
  console.log('Preview:', JSON.stringify(data).substring(0, 500))
}
