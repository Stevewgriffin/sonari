import { DRIVERS, PRESSURE_RESPONSES, RECOGNITION } from '../../utils/formData'

export default function StepCharacter({ data, onChange }) {
  const name = data.recipientName?.trim() || 'them'

  return (
    <div>
      <p className="section-label">Who They Are</p>

      <div className="field">
        <label>When {name} is at their best, what are they usually doing or talking about?</label>
        <textarea
          value={data.atBest}
          onChange={e => onChange({ atBest: e.target.value })}
          placeholder="This helps us write lyrics that sound like them, not just about them."
          rows={3}
        />
      </div>

      <div className="field">
        <label>What seems to give {name} the most energy and meaning?</label>
        <p className="subtitle">Choose what you notice most. People can be a mixture of all three.</p>
        <div className="voice-grid">
          {DRIVERS.map(d => (
            <button type="button" key={d.id}
              className={`voice-card${data.driver === d.id ? ' selected' : ''}`}
              aria-pressed={data.driver === d.id}
              onClick={() => onChange({ driver: d.id, secondaryDriver: data.secondaryDriver === d.id ? '' : data.secondaryDriver })}
            >
              <span className="voice-desc">{d.label}</span>
            </button>
          ))}
        </div>
      </div>

      {data.driver && <div className="field">
        <label htmlFor="secondaryDriver">What else is important to {name}? (optional)</label>
        <select id="secondaryDriver" value={data.secondaryDriver} onChange={e => onChange({ secondaryDriver: e.target.value })}>
          <option value="">No second choice / not sure</option>
          {DRIVERS.filter(d => d.id !== data.driver).map(d => <option key={d.id} value={d.id}>{d.label}</option>)}
        </select>
      </div>}

      <div className="field">
        <label htmlFor="pressureResponse">When things don't go as planned, how does {name} usually respond? (optional)</label>
        <select id="pressureResponse" value={data.pressureResponse} onChange={e => onChange({ pressureResponse: e.target.value })}>
          <option value="">Not sure / prefer to skip</option>
          {PRESSURE_RESPONSES.map(choice => <option key={choice} value={choice}>{choice}</option>)}
        </select>
      </div>

      <div className="field">
        <label htmlFor="recognition">Which of these would mean the most for {name} to hear? (optional)</label>
        <select id="recognition" value={data.recognition} onChange={e => onChange({ recognition: e.target.value })}>
          <option value="">Not sure / prefer to skip</option>
          {RECOGNITION.map(choice => <option key={choice} value={choice}>{choice}</option>)}
        </select>
      </div>

      <div className="field">
        <label>When life gets hard for {name}, what does it usually come back to?</label>
        <textarea
          value={data.hardTimes}
          onChange={e => onChange({ hardTimes: e.target.value })}
          placeholder="What do they worry about, protect, or fight for? (optional)"
          rows={3}
        />
      </div>

      <div className="field">
        <label>What's something {name} does or says that is completely, unmistakably them?</label>
        <textarea
          value={data.signature}
          onChange={e => onChange({ signature: e.target.value })}
          placeholder="A habit, a phrase, a way of being."
          rows={3}
        />
      </div>
    </div>
  )
}
