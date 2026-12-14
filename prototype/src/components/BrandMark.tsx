export function BrandMark({
  height = 42,
  className = '',
}: {
  height?: number
  className?: string
}) {
  return (
    <img
      className={`brand-logo ${className}`.trim()}
      src="/orion-logo.png"
      alt="Orion HRMS"
      style={{ height, width: 'auto', display: 'block' }}
    />
  )
}
