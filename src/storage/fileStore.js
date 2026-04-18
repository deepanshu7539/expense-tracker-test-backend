import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { randomUUID } from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataDir = path.join(__dirname, '../../data');
const usersFile = path.join(dataDir, 'users.json');
const expensesFile = path.join(dataDir, 'expenses.json');

const ensureDataFiles = async () => {
  await fs.mkdir(dataDir, { recursive: true });

  for (const file of [usersFile, expensesFile]) {
    try {
      await fs.access(file);
    } catch {
      await fs.writeFile(file, '[]', 'utf-8');
    }
  }
};

const readJson = async (filePath) => {
  await ensureDataFiles();
  const raw = await fs.readFile(filePath, 'utf-8');
  return JSON.parse(raw || '[]');
};

const writeJson = async (filePath, data) => {
  await ensureDataFiles();
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf-8');
};

export const findUserByEmail = async (email) => {
  const users = await readJson(usersFile);
  return users.find((user) => user.email.toLowerCase() === email.toLowerCase()) || null;
};

export const findUserById = async (id) => {
  const users = await readJson(usersFile);
  return users.find((user) => user.id === id) || null;
};

export const createUser = async ({ name, email, password }) => {
  const users = await readJson(usersFile);
  const normalizedEmail = email.toLowerCase();
  if (users.some((user) => user.email === normalizedEmail)) {
    throw new Error('Email already registered');
  }

  const user = {
    id: randomUUID(),
    name,
    email: normalizedEmail,
    password,
    createdAt: new Date().toISOString()
  };

  users.push(user);
  await writeJson(usersFile, users);
  return user;
};

const normalizeExpense = (expense) => ({
  ...expense,
  _id: expense.id
});

export const getExpenses = async ({ userId, page = 1, limit = 10, startDate, endDate, category, sortBy = 'date', order = 'desc' }) => {
  const expenses = await readJson(expensesFile);

  let filtered = expenses.filter((expense) => expense.userId === userId);

  if (startDate || endDate) {
    filtered = filtered.filter((expense) => {
      const expenseDate = new Date(expense.date);
      if (startDate && expenseDate < new Date(startDate)) return false;
      if (endDate && expenseDate > new Date(endDate)) return false;
      return true;
    });
  }

  if (category) {
    filtered = filtered.filter((expense) => expense.category === category);
  }

  const sortMultiplier = order === 'asc' ? 1 : -1;
  filtered.sort((a, b) => {
    if (sortBy === 'amount') {
      return (a.amount - b.amount) * sortMultiplier;
    }
    return (new Date(a.date) - new Date(b.date)) * sortMultiplier;
  });

  const total = filtered.length;
  const pages = Math.ceil(total / limit);
  const skip = (page - 1) * limit;
  const paginated = filtered.slice(skip, skip + Number(limit));

  return {
    expenses: paginated.map(normalizeExpense),
    total,
    pagination: {
      total,
      page: Number(page),
      limit: Number(limit),
      pages
    }
  };
};

export const createExpense = async ({ userId, title, amount, category, date, notes }) => {
  const expenses = await readJson(expensesFile);
  const expense = {
    id: randomUUID(),
    userId,
    title,
    amount: Number(amount),
    category,
    date: new Date(date).toISOString(),
    notes: notes || '',
    createdAt: new Date().toISOString()
  };

  expenses.push(expense);
  await writeJson(expensesFile, expenses);
  return normalizeExpense(expense);
};

export const findExpense = async ({ id, userId }) => {
  const expenses = await readJson(expensesFile);
  return expenses.find((expense) => expense.id === id && expense.userId === userId) || null;
};

export const updateExpense = async ({ id, userId, updates }) => {
  const expenses = await readJson(expensesFile);
  const index = expenses.findIndex((expense) => expense.id === id && expense.userId === userId);
  if (index === -1) {
    return null;
  }

  const expense = expenses[index];
  const updatedExpense = {
    ...expense,
    title: updates.title ?? expense.title,
    amount: updates.amount !== undefined ? Number(updates.amount) : expense.amount,
    category: updates.category ?? expense.category,
    date: updates.date ? new Date(updates.date).toISOString() : expense.date,
    notes: updates.notes !== undefined ? updates.notes : expense.notes
  };

  expenses[index] = updatedExpense;
  await writeJson(expensesFile, expenses);
  return normalizeExpense(updatedExpense);
};

export const deleteExpense = async ({ id, userId }) => {
  const expenses = await readJson(expensesFile);
  const filtered = expenses.filter((expense) => !(expense.id === id && expense.userId === userId));
  const deleted = filtered.length !== expenses.length;
  if (deleted) {
    await writeJson(expensesFile, filtered);
  }
  return deleted;
};

export const getSummary = async ({ userId, year, month }) => {
  const expenses = await readJson(expensesFile);
  const userExpenses = expenses
    .filter((expense) => expense.userId === userId)
    .map((expense) => ({ ...expense, date: new Date(expense.date) }));

  const currentDate = new Date();
  const currentYear = year ? Number(year) : currentDate.getFullYear();
  const currentMonth = month ? Number(month) - 1 : currentDate.getMonth();

  const startOfMonth = new Date(currentYear, currentMonth, 1);
  const endOfMonth = new Date(currentYear, currentMonth + 1, 0, 23, 59, 59, 999);
  const startOfYear = new Date(currentYear, 0, 1);
  const endOfYear = new Date(currentYear, 11, 31, 23, 59, 59, 999);

  const thisMonthExpenses = userExpenses.filter((expense) => expense.date >= startOfMonth && expense.date <= endOfMonth);
  const thisYearExpenses = userExpenses.filter((expense) => expense.date >= startOfYear && expense.date <= endOfYear);

  const thisMonth = thisMonthExpenses.reduce((sum, expense) => sum + Number(expense.amount), 0);
  const thisYear = thisYearExpenses.reduce((sum, expense) => sum + Number(expense.amount), 0);

  const categoryMap = thisMonthExpenses.reduce((map, expense) => {
    map[expense.category] = (map[expense.category] || 0) + Number(expense.amount);
    return map;
  }, {});

  const categoryBreakdown = Object.entries(categoryMap)
    .map(([category, amount]) => ({ _id: category, amount, count: thisMonthExpenses.filter((expense) => expense.category === category).length }))
    .sort((a, b) => b.amount - a.amount);

  const monthlyMap = thisYearExpenses.reduce((map, expense) => {
    const key = `${expense.date.getFullYear()}-${expense.date.getMonth() + 1}`;
    map[key] = (map[key] || 0) + Number(expense.amount);
    return map;
  }, {});

  const monthlyData = Object.entries(monthlyMap)
    .map(([key, amount]) => {
      const [yearLabel, monthLabel] = key.split('-').map(Number);
      return { _id: { year: yearLabel, month: monthLabel }, amount };
    })
    .sort((a, b) => a._id.month - b._id.month);

  return {
    thisMonth,
    thisYear,
    highestCategory: categoryBreakdown[0] || null,
    categoryBreakdown,
    monthlyData
  };
};
