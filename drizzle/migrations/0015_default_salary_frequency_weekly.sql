UPDATE settings SET salary_frequency = 'weekly', updated_at = now() WHERE id = 'global' AND salary_frequency = 'monthly';
