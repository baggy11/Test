-- CreateIndex
CREATE INDEX "recipes_tags_idx" ON "recipes" USING GIN ("tags");

-- CreateIndex
CREATE INDEX "recipes_mealTypes_idx" ON "recipes" USING GIN ("mealTypes");

-- CreateIndex
CREATE INDEX "recipes_equipment_idx" ON "recipes" USING GIN ("equipment");
