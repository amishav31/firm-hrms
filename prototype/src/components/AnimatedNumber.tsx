import { useEffect, useState } from 'react'
import { motion, useSpring, useTransform } from 'framer-motion'

export function AnimatedNumber({
  value,
  duration = 1.1,
  decimals = 0,
}: {
  value: number
  duration?: number
  decimals?: number
}) {
  const spring = useSpring(0, { stiffness: 70, damping: 22, duration: duration * 1000 })
  const display = useTransform(spring, (v) =>
    decimals > 0 ? v.toFixed(decimals) : Math.round(v).toLocaleString(),
  )
  const [text, setText] = useState(decimals > 0 ? (0).toFixed(decimals) : '0')

  useEffect(() => {
    spring.set(value)
  }, [spring, value])

  useEffect(() => {
    const unsub = display.on('change', (v) => setText(v))
    return () => unsub()
  }, [display])

  return <motion.span>{text}</motion.span>
}
