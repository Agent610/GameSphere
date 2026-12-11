import { useEffect, useState } from "react";
import apiRequest from "../../utils/api.js";
import "./NewsPanel.css";

function NewsPanel() {
  const [news, setNews] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    async function fetchNews() {
      try {
        const data = await apiRequest("/api/news");
        //const data = await apiRequest("/api/news-invalid");
        setNews(data.items);
      } catch (error) {
        console.error("Failed to load news:", error);
        setError("News is unavailable right now");
      }
    }

    fetchNews();
  }, []);

  return (
    <section className="news-panel">
      <h2>Gaming News</h2>

      {error && <p>{error}</p>}

      {news.map((article) => (
        <article key={article.url} className="news-card">
          <h3>{article.title}</h3>

          {article.imageUrl && (
            <img src={article.imageUrl} alt={article.title} />
          )}

          {article.summary && <p>{article.summary}</p>}

          {article.publishedAt && (
            <p>
              Published: {new Date(article.publishedAt).toLocaleDateString()}
            </p>
          )}
          <p>Source: {article.source}</p>

          <a href={article.url} target="_blank" rel="noreferrer">
            Read More
          </a>
        </article>
      ))}
    </section>
  );
}

export default NewsPanel;
