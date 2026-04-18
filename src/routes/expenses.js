import express from 'express';
import { auth } from '../middleware/auth.js';
import {
  getExpenses,
  createExpense,
  updateExpense,
  deleteExpense,
  getSummary
} from '../controllers/expenseController.js';

const router = express.Router();

router.use(auth);

router.get('/', getExpenses);
router.post('/', createExpense);
router.put('/:id', updateExpense);
router.delete('/:id', deleteExpense);
router.get('/summary/data', getSummary);

export default router;
