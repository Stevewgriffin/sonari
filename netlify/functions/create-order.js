/**
 * Older alias for /api/submit-order. It used to report success without storing
 * anything, so it now shares the same intake.
 */
import { handleSubmitOrder } from '../lib/submit-order.js'

export default handleSubmitOrder

export const config = { path: '/api/create-order' }
