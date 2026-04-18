import Expense from '../models/Expense.js';
import {
  createExpense as createExpenseFile,
  deleteExpense as deleteExpenseFile,
  findExpense as findExpenseFile,
  getExpenses as getExpensesFile,
  getSummary as getSummaryFile,
  updateExpense as updateExpenseFile
} from '../storage/fileStore.js';

const useFileStorage = process.env.DB_TYPE === 'file';

export const getExpenses = async (req, res) => {
  try {
    const { page = 1, limit = 10, startDate, endDate, category, sortBy = 'date', order = 'desc' } = req.query;

    if (useFileStorage) {
      const result = await getExpensesFile({
        userId: req.userId,
        page: Number(page),
        limit: Number(limit),
        startDate,
        endDate,
        category,
        sortBy,
        order
      });
      return res.json(result);
    }

    const filter = { userId: req.userId };

    if (startDate || endDate) {
      filter.date = {};
      if (startDate) filter.date.$gte = new Date(startDate);
      if (endDate) filter.date.$lte = new Date(endDate);
    }

    if (category) {
      filter.category = category;
    }

    const skip = (page - 1) * limit;
    const sortObj = { [sortBy]: order === 'asc' ? 1 : -1 };

    const expenses = await Expense.find(filter)
      .sort(sortObj)
      .skip(skip)
      .limit(Number(limit));

    const total = await Expense.countDocuments(filter);

    res.json({
      expenses,
      pagination: {
        total,
        page: Number(page),
        limit: Number(limit),
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const createExpense = async (req, res) => {
  try {
    const { title, amount, category, date, notes } = req.body;

    if (!title || !amount || !category || !date) {
      return res.status(400).json({ message: 'Please provide all required fields' });
    }

    if (useFileStorage) {
      const expense = await createExpenseFile({
        userId: req.userId,
        title,
        amount,
        category,
        date,
        notes
      });
      return res.status(201).json({ message: 'Expense created successfully', expense });
    }

    const expense = new Expense({
      userId: req.userId,
      title,
      amount,
      category,
      date,
      notes
    });

    await expense.save();
    res.status(201).json({ message: 'Expense created successfully', expense });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const updateExpense = async (req, res) => {
  try {
    const { id } = req.params;
    const { title, amount, category, date, notes } = req.body;

    if (useFileStorage) {
      const updated = await updateExpenseFile({
        id,
        userId: req.userId,
        updates: { title, amount, category, date, notes }
      });

      if (!updated) {
        return res.status(404).json({ message: 'Expense not found' });
      }

      return res.json({ message: 'Expense updated successfully', expense: updated });
    }

    const expense = await Expense.findOne({ _id: id, userId: req.userId });
    if (!expense) {
      return res.status(404).json({ message: 'Expense not found' });
    }

    if (title) expense.title = title;
    if (amount !== undefined) expense.amount = amount;
    if (category) expense.category = category;
    if (date) expense.date = date;
    if (notes !== undefined) expense.notes = notes;

    await expense.save();
    res.json({ message: 'Expense updated successfully', expense });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const deleteExpense = async (req, res) => {
  try {
    const { id } = req.params;

    if (useFileStorage) {
      const removed = await deleteExpenseFile({ id, userId: req.userId });
      if (!removed) {
        return res.status(404).json({ message: 'Expense not found' });
      }
      return res.json({ message: 'Expense deleted successfully' });
    }

    const expense = await Expense.findOneAndDelete({ _id: id, userId: req.userId });
    if (!expense) {
      return res.status(404).json({ message: 'Expense not found' });
    }

    res.json({ message: 'Expense deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getSummary = async (req, res) => {
  try {
    const { year, month } = req.query;

    if (useFileStorage) {
      const summary = await getSummaryFile({
        userId: req.userId,
        year,
        month
      });
      return res.json(summary);
    }

    const currentDate = new Date();
    const currentYear = year ? Number(year) : currentDate.getFullYear();
    const currentMonth = month ? Number(month) - 1 : currentDate.getMonth();

    const startOfMonth = new Date(currentYear, currentMonth, 1);
    const endOfMonth = new Date(currentYear, currentMonth + 1, 0);

    const startOfYear = new Date(currentYear, 0, 1);
    const endOfYear = new Date(currentYear, 11, 31);

    const thisMonthExpenses = await Expense.aggregate([
      {
        $match: {
          userId: req.userId,
          date: { $gte: startOfMonth, $lte: endOfMonth }
        }
      },
      {
        $group: {
          _id: null,
          total: { $sum: '$amount' }
        }
      }
    ]);

    const thisYearExpenses = await Expense.aggregate([
      {
        $match: {
          userId: req.userId,
          date: { $gte: startOfYear, $lte: endOfYear }
        }
      },
      {
        $group: {
          _id: null,
          total: { $sum: '$amount' }
        }
      }
    ]);

    const categoryBreakdown = await Expense.aggregate([
      {
        $match: {
          userId: req.userId,
          date: { $gte: startOfMonth, $lte: endOfMonth }
        }
      },
      {
        $group: {
          _id: '$category',
          amount: { $sum: '$amount' },
          count: { $sum: 1 }
        }
      },
      { $sort: { amount: -1 } }
    ]);

    const monthlyData = await Expense.aggregate([
      {
        $match: {
          userId: req.userId,
          date: { $gte: startOfYear, $lte: endOfYear }
        }
      },
      {
        $group: {
          _id: {
            year: { $year: '$date' },
            month: { $month: '$date' }
          },
          amount: { $sum: '$amount' }
        }
      },
      { $sort: { '_id.month': 1 } }
    ]);

    res.json({
      thisMonth: thisMonthExpenses[0]?.total || 0,
      thisYear: thisYearExpenses[0]?.total || 0,
      highestCategory: categoryBreakdown[0] || null,
      categoryBreakdown,
      monthlyData
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
