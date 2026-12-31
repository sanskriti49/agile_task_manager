const { readActivity } = require("../services/activity");

exports.getProjectActivities = async (req, res) => {
	const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 40));
	const before = req.query.before && !Number.isNaN(Date.parse(req.query.before)) ? req.query.before : null;
	const items = await readActivity({ projectId: req.params.projectId, before, limit: limit + 1 });
	const page = items.slice(0, limit);
	res.json({ items: page, next: items.length > limit ? page[page.length - 1].created_at : null });
};
