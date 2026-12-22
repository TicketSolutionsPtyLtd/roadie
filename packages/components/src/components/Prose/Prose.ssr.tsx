import { Prose } from '.'

const days = ['Friday', 'Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday']

// A table wider than the page scrolls in a region Prose adds after it mounts.
export const WideTable = () => (
  <Prose>
    <h2>Set times</h2>
    <table>
      <thead>
        <tr>
          {days.map((day) => (
            <th key={day}>{day}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        <tr>
          {days.map((day) => (
            <td key={day}>Marzipan-Thunderclap</td>
          ))}
        </tr>
      </tbody>
    </table>
    <p>Gates open at 11am.</p>
  </Prose>
)
