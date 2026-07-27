import { describe, expect, it } from "vitest";
import {
  detectPlatform,
  findJsonLdRecipe,
  jsonLdToRecipe,
  parseFreeText,
  parseIngredientLine,
  parseIsoDuration,
} from "./extract";

describe("ingredient line parsing", () => {
  it("parses a plain metric line", () => {
    expect(parseIngredientLine("300 g chicken breast")).toMatchObject({
      quantity: 300,
      unit: "GRAM",
      name: "chicken breast",
    });
  });

  it("parses mixed numbers", () => {
    expect(parseIngredientLine("2 1/2 tbsp olive oil")).toMatchObject({
      quantity: 2.5,
      unit: "TABLESPOON",
      name: "olive oil",
    });
  });

  it("parses vulgar fractions", () => {
    expect(parseIngredientLine("½ tsp salt")).toMatchObject({
      quantity: 0.5,
      unit: "TEASPOON",
      name: "salt",
    });
  });

  it("parses a bare fraction with no whole part", () => {
    expect(parseIngredientLine("1/4 cup rice")).toMatchObject({
      quantity: 0.25,
      unit: "CUP",
      name: "rice",
    });
  });

  it("takes the midpoint of a range", () => {
    // "2-3 cloves" is genuinely ambiguous; the midpoint is less wrong than
    // arbitrarily picking an end, and rounds sensibly once merged.
    expect(parseIngredientLine("2-3 cloves garlic")).toMatchObject({
      quantity: 2.5,
      unit: "CLOVE",
      name: "garlic",
    });
  });

  it("splits a trailing preparation note", () => {
    expect(parseIngredientLine("1 onion, finely diced")).toMatchObject({
      quantity: 1,
      name: "onion",
      note: "finely diced",
    });
  });

  it("defaults to a count unit when none is given", () => {
    expect(parseIngredientLine("3 eggs")).toMatchObject({
      quantity: 3,
      unit: "PIECE",
      name: "eggs",
    });
  });

  it("does not mistake a food word for a unit", () => {
    // "chicken" is not a unit, so it must stay in the name.
    expect(parseIngredientLine("2 chicken breasts")).toMatchObject({
      quantity: 2,
      unit: "PIECE",
      name: "chicken breasts",
    });
  });

  it("flags optional ingredients", () => {
    expect(parseIngredientLine("1 tbsp chilli flakes (optional)")?.optional).toBe(true);
  });

  it("strips list bullets", () => {
    expect(parseIngredientLine("- 200 g feta")).toMatchObject({ quantity: 200, name: "feta" });
  });

  it("returns null for an empty line", () => {
    expect(parseIngredientLine("   ")).toBeNull();
  });
});

describe("ISO durations", () => {
  it("parses hours and minutes", () => {
    expect(parseIsoDuration("PT1H15M")).toBe(75);
    expect(parseIsoDuration("PT30M")).toBe(30);
    expect(parseIsoDuration("PT2H")).toBe(120);
  });

  it("returns undefined for junk", () => {
    expect(parseIsoDuration("soon")).toBeUndefined();
    expect(parseIsoDuration(undefined)).toBeUndefined();
  });
});

describe("JSON-LD extraction", () => {
  const html = `
    <html><head>
    <script type="application/ld+json">
    {
      "@context": "https://schema.org",
      "@graph": [
        { "@type": "WebSite", "name": "A Food Blog" },
        {
          "@type": "Recipe",
          "name": "Greek Chicken Orzo",
          "description": "A one-pan dinner.",
          "recipeYield": "4 servings",
          "prepTime": "PT15M",
          "cookTime": "PT25M",
          "recipeCuisine": "Greek",
          "keywords": "chicken, orzo, one pan",
          "recipeIngredient": ["500 g chicken thigh", "200 g orzo", "2 cloves garlic"],
          "recipeInstructions": [
            { "@type": "HowToStep", "text": "Brown the chicken." },
            { "@type": "HowToStep", "text": "Add the orzo and stock." }
          ]
        }
      ]
    }
    </script>
    </head><body></body></html>`;

  it("finds a Recipe nested inside @graph", () => {
    const node = findJsonLdRecipe(html);
    expect(node).not.toBeNull();
    expect(node?.name).toBe("Greek Chicken Orzo");
  });

  it("converts it into our shape", () => {
    const recipe = jsonLdToRecipe(findJsonLdRecipe(html)!);
    expect(recipe).toMatchObject({
      title: "Greek Chicken Orzo",
      servings: 4,
      prepMinutes: 15,
      cookMinutes: 25,
      cuisine: "Greek",
    });
    expect(recipe?.ingredients).toHaveLength(3);
    expect(recipe?.ingredients?.[0]).toMatchObject({ quantity: 500, unit: "GRAM" });
    expect(recipe?.steps).toHaveLength(2);
    expect(recipe?.tags).toContain("chicken");
  });

  it("survives malformed JSON-LD without throwing", () => {
    const broken = `<script type="application/ld+json">{ not json </script>`;
    expect(findJsonLdRecipe(broken)).toBeNull();
  });

  it("returns null when there is no recipe on the page", () => {
    expect(
      findJsonLdRecipe(`<script type="application/ld+json">{"@type":"Article"}</script>`),
    ).toBeNull();
  });
});

describe("free-text parsing", () => {
  it("reads a caption with headings", () => {
    const caption = `HIGH PROTEIN CHICKEN WRAPS

Ingredients:
2 chicken breasts
1 tbsp smoked paprika
2 protein wraps
100 g greek yogurt

Method:
1. Season and cook the chicken.
2. Warm the wraps.
3. Fill and roll.`;

    const parsed = parseFreeText(caption);
    expect(parsed.title).toBe("HIGH PROTEIN CHICKEN WRAPS");
    expect(parsed.ingredients).toHaveLength(4);
    expect(parsed.steps).toHaveLength(3);
    expect(parsed.steps?.[0]?.text).toBe("Season and cook the chicken.");
  });

  it("falls back to line shape when there are no headings", () => {
    const caption = `Creamy Tomato Pasta
300 g pasta
1 can chopped tomatoes
Cook the pasta in well salted water until it is just al dente, then drain it.`;

    const parsed = parseFreeText(caption);
    expect(parsed.ingredients?.length).toBeGreaterThanOrEqual(2);
    expect(parsed.steps?.length).toBeGreaterThanOrEqual(1);
  });

  it("returns undefined fields rather than empty junk", () => {
    const parsed = parseFreeText("just some words");
    expect(parsed.ingredients).toBeUndefined();
  });
});

describe("platform detection", () => {
  it("identifies the major sources", () => {
    expect(detectPlatform("https://www.instagram.com/reel/abc")).toBe("INSTAGRAM");
    expect(detectPlatform("https://www.tiktok.com/@x/video/1")).toBe("TIKTOK");
    expect(detectPlatform("https://youtu.be/abc")).toBe("YOUTUBE");
    expect(detectPlatform("https://www.bbcgoodfood.com/recipes/x")).toBe("WEBSITE");
  });

  it("treats an unparseable URL as a website", () => {
    expect(detectPlatform("not a url")).toBe("WEBSITE");
  });
});
